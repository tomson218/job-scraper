"""Employment type (working time) detected from the offer text (scraper/parsing/employment.py), stored, filtered."""
from __future__ import annotations

from conftest import USER

import pytest

from scraper.jobs import alive
from scraper.storage import db, db_checks, db_schema, db_state
from scraper.parsing import employment
from scraper.parsing.models import Offer


@pytest.mark.parametrize("text, expected", [
    ("Wymiar pracy: pełny etat", ["full"]),
    ("Full-time, B2B", ["full"]),
    ("niepełny etat", ["part"]),
    ("Praca na 1/2 etatu", ["part"]),
    ("Part time job for students", ["part"]),
    ("pełny etat, część etatu", ["full", "part"]),
    ("Praca tymczasowa – magazyn", ["temp"]),
    ("praca sezonowa", ["temp"]),
    ("Data Analyst, SQL, Python", []),
    ("", []),
])
def test_detect_reads_the_working_time(text, expected):
    result = employment.detect(text)

    assert result == expected


def test_listing_text_sets_the_employment_type_when_saving(seed):
    uid, = seed(Offer("pracuj", "Magazynier – pół etatu", "https://p/1", company="Alfa", tags=["temporary"]))

    result = db.get_offer(USER, uid)["employment"]
    expected = ",part,temp,"
    assert result == expected


def test_page_fills_a_missing_type_but_never_replaces_the_listing_one(seed):
    unknown, known = seed(Offer("pracuj", "Analityk", "https://p/a", company="Alfa"),
                          Offer("pracuj", "Analityk full-time", "https://p/b", company="Beta"))
    db_checks.save_alive(unknown, "ok", employment=["part"])
    db_checks.save_alive(known, "ok", employment=["part"])

    result = (db.get_offer(USER, unknown)["employment"], db.get_offer(USER, known)["employment"])
    expected = (",part,", ",full,")
    assert result == expected


def test_liveness_check_reads_the_type_from_the_page():
    class Response:
        status_code, url, history = 200, "https://www.pracuj.pl/praca/a,oferta,1", []
        text = "<html><body><h1>Analityk</h1><p>Wymiar pracy: część etatu</p></body></html>"
        headers = {"content-type": "text/html"}

    class Session:
        def get(self, *_a, **_k):
            return Response()

    result = alive.check_one(Session(), "pracuj", Response.url)["employment"]
    expected = ["part"]
    assert result == expected


def test_migration_v11_reads_saved_texts_and_keeps_user_data(seed):
    uid, = seed(Offer("pracuj", "Analityk", "https://p/m", company="Alfa"))
    db_state.update_offer(USER, uid, status="applied", note="wysłane CV")
    db_checks.save_page_text(uid, "Oferujemy: umowa o pracę, pełny etat")
    with db.connect() as con:
        con.execute("UPDATE offers SET employment=''")
        con.execute("UPDATE meta SET value='10' WHERE key='schema_version'")

    db.init()

    row = db.get_offer(USER, uid)
    result = (row["status"], row["note"], row["employment"], db.get_meta("schema_version"))
    expected = ("applied", "wysłane CV", ",full,", db_schema.SCHEMA_VERSION)
    assert result == expected


def test_api_filters_by_type_and_by_not_stated(client, seed):
    seed(Offer("pracuj", "Analityk full-time", "https://p/f", company="A"),
         Offer("pracuj", "Analityk part-time", "https://p/p", company="B"),
         Offer("pracuj", "Analityk", "https://p/n", company="C"))

    def titles(params: str) -> list[str]:
        return sorted(o["title"] for o in client.get(f"/api/offers?status=all&{params}").get_json()["offers"])

    result = (titles("employment=part"), titles("employment=full,none"))
    expected = (["Analityk part-time"], ["Analityk", "Analityk full-time"])
    assert result == expected


def test_api_lists_types_per_offer_and_in_meta(client, seed):
    seed(Offer("pracuj", "Analityk full-time", "https://p/f", company="A"))

    result = (client.get("/api/offers?status=all").get_json()["offers"][0]["employment"],
              client.get("/api/meta").get_json()["employment_types"])
    expected = (["full"], [["full", "Full-time"], ["part", "Part-time"], ["temp", "Temporary"]])
    assert result == expected

