"""Voivodeships, remote and abroad offers, work modes and the location filters."""
from __future__ import annotations

from conftest import USER

import pytest

from scraper.parsing import detect
from scraper.storage import db, db_read
from scraper.parsing import geo, models


def O(title, url, **kw):  # noqa: N802 – short offer constructor for tests
    return models.Offer(kw.pop("source", "pracuj"), title, f"https://p/{url}", **kw)


def row(uid):
    return db.get_offer(USER, uid)


@pytest.mark.parametrize("loc,expected", [
    ("Zdalnie, Lisbon", True), ("Stockholm Metropolitan Area", True), ("Bengaluru", True),
    ("Zdalnie", False), ("Zdalnie, Poland", False), ("Kraków", False), ("Zdalnie, Nagłowice", False), ("", False),
])
def test_is_abroad(loc, expected):
    result = geo.is_abroad(loc)

    assert result is expected


def test_work_mode_detection():
    result = (
        detect.work_mode_from("praca hybrydowa (2 dni w tyg. stacjonarnie)", False),
        detect.work_mode_from("praca stacjonarna", False),
        detect.work_mode_from("praca zdalna praca hybrydowa", True),
        O("Analityk (praca hybrydowa)", 1, location="Kraków").finalize().work_mode,
    )
    expected = ("hybrid", "office", "remote", "hybrid")
    assert result == expected


def test_voivodeship_with_remote_skips_offers_abroad(seed):
    kielce, pl_remote, lisbon, krakow = seed(
        O("A", 1, location="Kielce"), O("B", 2, location="Zdalnie", remote=True),
        O("C", 3, location="Zdalnie, Lisbon", remote=True), O("D", 4, location="Kraków"))

    only, _ = db_read.query_offers(USER, voivodeships=["swietokrzyskie"])
    with_remote, _ = db_read.query_offers(USER, voivodeships=["swietokrzyskie"], with_remote=True)
    tab, _ = db_read.query_offers(USER, status="remote")

    result = {
        "voivodeship_only": [o["uid"] for o in only],
        "with_remote": {o["uid"] for o in with_remote},
        "remote_tab": [o["uid"] for o in tab],
        "remote_count": db_read.stats(USER)["remote"],
    }
    expected = {
        "voivodeship_only": [kielce],
        "with_remote": {kielce, pl_remote},
        "remote_tab": [pl_remote],
        "remote_count": 1,
    }
    assert result == expected


def test_hybrid_exp_and_category_filters(seed):
    hyb, rem, known = seed(O("Magazynier hybrydowo", 1, location="Kraków, hybrydowo"),
                           O("Tester", 2, location="Zdalnie", remote=True),
                           O("Analityk", 3, location="Kielce"))
    with db.connect() as con:
        con.execute("UPDATE offers SET req_years=2 WHERE uid=?", (known,))

    result = {
        "hybrid": [o["uid"] for o in db_read.query_offers(USER, hybrid=True)[0]],
        "hybrid_or_remote": {o["uid"] for o in db_read.query_offers(USER, hybrid=True, remote=True)[0]},
        "exp_2": [o["uid"] for o in db_read.query_offers(USER, exp="2")[0]],
        "exp_unknown": {o["uid"] for o in db_read.query_offers(USER, exp="unknown")[0]},
        "category": [o["uid"] for o in db_read.query_offers(USER, categories=["warehouse"])[0]],
        "subcategory": [o["uid"] for o in db_read.query_offers(USER, categories=["analysis.business", "qa"])[0]],
    }
    expected = {
        "hybrid": [hyb],
        "hybrid_or_remote": {hyb, rem},
        "exp_2": [known],
        "exp_unknown": {hyb, rem},
        "category": [hyb],
        "subcategory": [rem],
    }
    assert result == expected


def test_migration_v3_fills_work_mode_and_abroad(seed):
    uid, = seed(O("X", 1, location="Zdalnie, Dublin", remote=True))
    with db.connect() as con:
        con.execute("UPDATE offers SET work_mode='', abroad=0")
        con.execute("UPDATE meta SET value='2' WHERE key='schema_version'")

    db.init()

    result = (row(uid)["work_mode"], row(uid)["abroad"])
    expected = ("remote", 1)
    assert result == expected
