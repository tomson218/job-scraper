"""Required English level detected from the offer text (scraper/parsing/english.py) and its path to the API."""
from __future__ import annotations

from conftest import USER

import pytest

from scraper.jobs import alive
from scraper.storage import db, db_checks, db_schema, db_state
from scraper.parsing import english
from scraper.parsing.models import Offer


@pytest.mark.parametrize("text, expected", [
    ("Requirements: English B2, SQL", "b"),
    ("Język angielski na poziomie min. C1", "c"),
    ("j. ang. B1", "b"),
    ("Fluent English (spoken and written)", "c"),
    ("komunikatywna znajomość języka angielskiego", "b"),
    ("Biegła znajomość języka angielskiego", "c"),
    ("English: upper-intermediate or advanced", "b"),
    ("English pre-intermediate is enough", "a"),
    ("English B2/C1", "b"),
    ("English C1. German B1 is a plus", "c"),
    ("English B2, German C1", "b"),
    ("Fluent German, English A2", "a"),
    ("English C1, kontrakt B2B", "c"),
    ("Python, SQL, kontrakt B2B", ""),
    ("", ""),
    (None, ""),
])
def test_detect_english_level(text, expected):
    result = english.detect(text)

    assert result == expected


def test_code_wins_over_words():
    result = english.detect("Very good English (B1)")
    expected = "b"
    assert result == expected


def test_save_alive_stores_english_and_keeps_it_when_not_read(seed):
    uid, = seed(Offer("pracuj", "Analityk", "https://p/en", company="Alfa"))

    db_checks.save_alive(uid, "ok", english="c")
    db_checks.save_alive(uid, "unknown")

    result = db.get_offer(USER, uid)["english"]
    expected = "c"
    assert result == expected


def test_offer_not_checked_has_no_english(seed):
    uid, = seed(Offer("pracuj", "Analityk", "https://p/en", company="Alfa"))

    result = db.get_offer(USER, uid)["english"]

    assert result is None


def test_migration_v5_reads_english_from_saved_text_and_keeps_user_data(seed):
    uid, = seed(Offer("pracuj", "Analityk", "https://p/en", company="Alfa"))
    db_state.update_offer(USER, uid, status="applied", note="wysłane CV")
    db_checks.save_page_text(uid, "Wymagania:\nangielski B2\nSQL")
    with db.connect() as con:
        con.execute("UPDATE offers SET english=NULL")
        con.execute("UPDATE meta SET value='4' WHERE key='schema_version'")

    db.init()

    row = db.get_offer(USER, uid)
    result = (row["status"], row["note"], row["english"], db.get_meta("schema_version"))
    expected = ("applied", "wysłane CV", "b", db_schema.SCHEMA_VERSION)
    assert result == expected


def test_api_returns_english(client, seed):
    uid, = seed(Offer("pracuj", "Analityk", "https://p/en", company="Alfa"))
    db_checks.save_alive(uid, "ok", english="b")

    result = client.get("/api/offers?status=all").get_json()["offers"][0]["english"]
    expected = "b"
    assert result == expected


def test_liveness_check_reads_english_from_the_page():
    class Response:
        status_code, url, history = 200, "https://www.pracuj.pl/praca/a,oferta,1", []
        text = "<html><body><h1>Analityk</h1><p>Wymagamy: SQL, język angielski B2</p></body></html>"
        headers = {"content-type": "text/html"}

    class Session:
        def get(self, *_a, **_k):
            return Response()

    result = alive.check_one(Session(), "pracuj", Response.url)["english"]
    expected = "b"
    assert result == expected
