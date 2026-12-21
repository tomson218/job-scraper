"""Offline tests of saving, merging, filtering and migrating offers in a fresh database."""
from conftest import USER

import tempfile
from pathlib import Path

from scraper.storage import db, db_checks, db_read, db_save, db_state
from scraper.parsing import models, geo


def test_db_roundtrip():
    tmp = Path(tempfile.mkdtemp()) / "t.db"
    db.DB_PATH = tmp
    db.init()
    o1 = models.Offer("justjoin", "Data Engineer", "https://a/1", company="ACME Sp. z o.o.", keywords=["Data Engineer"]).finalize()
    o2 = models.Offer("pracuj", "Data Engineer (K/M/X)", "https://b/2", company="ACME", keywords=["SQL"]).finalize()

    first_upsert = db_save.upsert([o1, o2])
    second_upsert = db_save.upsert([o1])
    all_rows, all_total = db_read.query_offers(USER, status="all")
    db_state.update_offer(USER, o1.uid, status="applied", starred=1)
    applied_rows, applied_total = db_read.query_offers(USER, status="applied")

    result = {
        "first_upsert": first_upsert,
        "second_upsert": second_upsert,
        "total": all_total,
        "duplicate_detected": bool(all_rows[0]["also_on"]),  # a duplicate across boards should be detected
        "applied_total": applied_total,
        "applied_starred": applied_rows[0]["starred"],
    }
    expected = {
        "first_upsert": 2,
        "second_upsert": 0,
        "total": 1,  # the same offer on two boards is one card (the other board is under "also on")
        "duplicate_detected": True,
        "applied_total": 1,
        "applied_starred": 1,
    }
    assert result == expected


def _fresh_db():
    db.DB_PATH = Path(tempfile.mkdtemp()) / "t.db"
    db.init()


def test_variants_collapsed():
    _fresh_db()
    a = models.Offer("justjoin", "Data Engineer", "https://j/1", company="Sii Polska", location="Kraków, Gdańsk, Łódź").finalize()
    b = models.Offer("justjoin", "Data Engineer", "https://j/2", company="Sii Polska", location="Gdańsk, Łódź, Kraków").finalize()
    c = models.Offer("justjoin", "Data Engineer", "https://j/3", company="Sii Polska", location="Łódź, Wrocław").finalize()

    new_count = db_save.upsert([a, b, c])
    rows, total = db_read.query_offers(USER, status="all")
    repeated = db_save.upsert([b])

    result = {
        "new": new_count,
        "total": total,
        "variants": rows[0]["variants"],
        "voivodeships": set(geo.voivodeships(rows[0]["location"])),
        "repeated": repeated,
    }
    expected = {
        "new": 1,
        "total": 1,
        "variants": 2,
        "voivodeships": {"malopolskie", "pomorskie", "lodzkie", "dolnoslaskie"},
        "repeated": 0,
    }
    assert result == expected


def _companies(**kw) -> set[str]:
    return {r["company"] for r in db_read.query_offers(USER, status="all", **kw)[0]}


def test_filters():
    _fresh_db()
    offers = [
        models.Offer("pracuj", "Junior SQL", "https://p/1", company="A", location="Kielce", tags=["umowa o pracę"]),
        models.Offer("pracuj", "Senior Dev", "https://p/2", company="B", location="Gdańsk", tags=["kontrakt B2B"]),
        models.Offer("pracuj", "Analityk", "https://p/3", company="C", location="Zdalnie", remote=True, tags=["B2B", "UoP"]),
    ]
    db_save.upsert([o.finalize() for o in offers])

    result = {
        "uop": _companies(contracts=["uop"]),
        "hide_b2b_only": _companies(hide_b2b_only=True),
        "voivodeship": _companies(voivodeships=["swietokrzyskie"]),
        "voivodeship_with_remote": _companies(voivodeships=["swietokrzyskie"], with_remote=True),
        "max_level": _companies(max_level=1),
        "max_level_known_only": _companies(max_level=1, level_unknown=False),
    }
    expected = {
        "uop": {"A", "C"},
        "hide_b2b_only": {"A", "C"},
        "voivodeship": {"A"},
        "voivodeship_with_remote": {"A", "C"},
        "max_level": {"A", "C"},
        "max_level_known_only": {"A"},
    }
    assert result == expected


def test_bulk_star_and_hide_dead():
    _fresh_db()
    offers = [
        models.Offer("pracuj", "Junior SQL", "https://p/1", company="A", location="Kielce", tags=["umowa o pracę"]),
        models.Offer("pracuj", "Senior Dev", "https://p/2", company="B", location="Gdańsk", tags=["kontrakt B2B"]),
        models.Offer("pracuj", "Analityk", "https://p/3", company="C", location="Zdalnie", remote=True, tags=["B2B", "UoP"]),
    ]
    db_save.upsert([o.finalize() for o in offers])
    uids = [r["uid"] for r in db_read.query_offers(USER, status="all")[0]]

    starred = db_state.update_many(USER, uids, starred=1)
    db_checks.save_alive(uids[0], "dead", "HTTP 404")

    result = (starred, db_read.stats(USER)["starred"], db_read.query_offers(USER, status="all", hide_dead=True)[1])
    expected = (3, 3, 2)
    assert result == expected


def test_migration_from_v1():
    import sqlite3
    path = Path(tempfile.mkdtemp()) / "old.db"
    con = sqlite3.connect(path)
    con.executescript(db.SCHEMA)          # old schema, without the new columns
    ins = ("INSERT INTO offers (uid, source, title, company, location, tags, url, dup_key, first_seen, last_seen, status, starred) "
           "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
    t = "2026-11-05T10:00:00+00:00"
    con.executemany(ins, [
        ("u1", "justjoin", "Data Engineer", "GFT", "Kraków, Łódź", "B2B", "https://j/1", "data engineer|gft", t, t, "new", 0),
        ("u2", "justjoin", "Data Engineer", "GFT", "Łódź, Kraków", "B2B", "https://j/2", "data engineer|gft", t, t, "applied", 0),
        ("u3", "solidjobs", "Programista", "Firma", ".NET", "", "https://s/1", "programista|firma", t, t, "new", 0),
        ("o1", "olx", "Kierowca", "X", "Kielce", "", "https://www.olx.pl/d/oferta/praca/a-ID1.html", "", t, t, "rejected", 0),
        ("o2", "olx", "Kierowca", "X", "Kielce", "", "https://www.olx.pl/oferta/praca/a-ID1.html", "", t, t, "new", 0),
    ])
    con.commit(); con.close()
    db.DB_PATH = path

    db.init()
    rows, total = db_read.query_offers(USER, status="all")
    db.init()                               # a second migration breaks nothing
    total_after_second_init = db_read.query_offers(USER, status="all")[1]

    by = {r["source"]: r for r in rows}
    result = {
        "total": total,
        # the copy with your status is kept
        "justjoin": (by["justjoin"]["status"], by["justjoin"]["variants"], by["justjoin"]["contract"]),
        "justjoin_malopolskie": "malopolskie" in by["justjoin"]["voivodeship"],
        "solidjobs": (by["solidjobs"]["location"], ".NET" in by["solidjobs"]["tags"]),
        "olx": (by["olx"]["status"], "/d/" in by["olx"]["url"]),
        "total_after_second_init": total_after_second_init,
    }
    expected = {
        "total": 3,
        "justjoin": ("applied", 1, ",b2b,"),
        "justjoin_malopolskie": True,
        "solidjobs": ("", True),
        "olx": ("rejected", False),
        "total_after_second_init": 3,
    }
    assert result == expected
