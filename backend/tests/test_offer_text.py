"""Saving the offer page text for applied offers (offers expire – the text stays for interview preparation)."""
from __future__ import annotations

from conftest import USER

from scraper.jobs import alive, alive_page, alive_run
from scraper.settings import settings_store
from scraper.storage import db, db_checks, db_schema, db_state
from scraper.parsing import models

PAGE = """<html><head><script>var x = 1;</script></head><body>
<nav>Menu Oferty Firmy</nav>
<h1>Analityk danych</h1>
<p>Wymagamy:   SQL, Python</p>
<footer>Copyright portal</footer>
</body></html>"""


def offer(n: int, **kw) -> models.Offer:
    return models.Offer("pracuj", f"Analityk {n}", f"https://www.pracuj.pl/praca/a,oferta,{n}", **kw)


def set_status(uid: str, status: str) -> None:
    db_state.update_offer(USER, uid, status=status)


def run_alive(monkeypatch, page_text: str = "Treść oferty") -> list[str]:
    """Liveness check with a fake page download; returns the uids that were requested."""
    requested: list[str] = []

    def fake_check(_session, _source, url, *_args):
        requested.append(url)
        return {"state": "ok", "note": "", "text": page_text, "skills": [], "flags": []}

    monkeypatch.setattr(alive_run, "check_one", fake_check)
    monkeypatch.setattr(alive_run.time, "sleep", lambda _s: None)
    alive_run.run_check(settings_store.load(USER), lambda _m: None, lambda: False)
    return requested


# ------------------------------------------------------------------ extracting the text
def test_readable_text_keeps_content_lines_without_menus_and_scripts():
    result = alive_page.readable_text(PAGE)
    expected = "Analityk danych\nWymagamy: SQL, Python"
    assert result == expected


def test_check_one_returns_the_page_text():
    class Response:
        status_code, url, history, text = 200, "https://www.pracuj.pl/praca/a,oferta,1", [], PAGE
        headers = {"content-type": "text/html"}

    class Session:
        def get(self, *_a, **_k):
            return Response()

    result = alive.check_one(Session(), "pracuj", Response.url)["text"]
    expected = "Analityk danych\nWymagamy: SQL, Python"
    assert result == expected


# ------------------------------------------------------------------ saving
def test_text_is_saved_only_for_applied_and_interview_offers(seed, monkeypatch):
    applied, interview, new = seed(offer(1), offer(2), offer(3))
    set_status(applied, "applied")
    set_status(interview, "interview")

    run_alive(monkeypatch)

    result = {uid: db_checks.get_page_text(uid) is not None for uid in (applied, interview, new)}
    expected = {applied: True, interview: True, new: False}
    assert result == expected


def test_first_saved_text_is_kept(seed, monkeypatch):
    uid, = seed(offer(1))
    set_status(uid, "applied")
    run_alive(monkeypatch, "Pierwsza wersja")

    saved_again = db_checks.save_page_text(uid, "Druga wersja")

    result = (saved_again, db_checks.get_page_text(uid)["text"])
    expected = (False, "Pierwsza wersja")
    assert result == expected


def test_applied_offer_without_text_is_due_for_a_check_even_if_checked_recently(seed, monkeypatch):
    applied, new = seed(offer(1), offer(2))
    set_status(applied, "applied")
    db_checks.save_alive(applied, "ok")
    db_checks.save_alive(new, "ok")

    requested = run_alive(monkeypatch)

    result = requested
    expected = ["https://www.pracuj.pl/praca/a,oferta,1"]
    assert result == expected


def test_empty_text_is_not_saved(seed):
    uid, = seed(offer(1))

    result = (db_checks.save_page_text(uid, "   "), db_checks.get_page_text(uid))
    expected = (False, None)
    assert result == expected


def test_migration_v4_keeps_user_data(seed):
    uid, = seed(offer(1))
    db_state.update_offer(USER, uid, status="applied", note="wysłane CV")
    with db.connect() as con:
        con.execute("UPDATE meta SET value='3' WHERE key='schema_version'")

    db.init()

    row = db.get_offer(USER, uid)
    result = (row["status"], row["note"], row["page_text"], db.get_meta("schema_version"))
    expected = ("applied", "wysłane CV", None, db_schema.SCHEMA_VERSION)
    assert result == expected


# ------------------------------------------------------------------ API
def test_offer_list_has_flag_but_not_the_text(client, seed):
    uid, = seed(offer(1))
    set_status(uid, "applied")
    db_checks.save_page_text(uid, "Długi opis oferty")

    o = client.get("/api/offers?status=all").get_json()["offers"][0]

    result = (o["has_text"], "page_text" in o)
    expected = (True, False)
    assert result == expected


def test_offer_text_endpoint(client, seed):
    with_text, without = seed(offer(1), offer(2))
    db_checks.save_page_text(with_text, "Opis stanowiska")

    found = client.get(f"/api/offers/{with_text}/text")
    missing = client.get(f"/api/offers/{without}/text")

    result = (found.status_code, found.get_json()["text"], missing.status_code)
    expected = (200, "Opis stanowiska", 404)
    assert result == expected


def test_search_finds_words_in_the_saved_text(client, seed):
    uid, _other = seed(offer(1), offer(2))
    db_checks.save_page_text(uid, "Praca z Kubernetes i Airflow")

    offers = client.get("/api/offers?status=all&q=airflow").get_json()["offers"]

    result = [o["uid"] for o in offers]
    expected = [uid]
    assert result == expected
