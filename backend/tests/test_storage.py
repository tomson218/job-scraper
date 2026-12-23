from conftest import USER
"""Database file: automatic rename data/oferty.db -> data/offers.db (v3)."""
import sqlite3

import pytest

from scraper.storage import db, db_read, db_save
from scraper.parsing import models


@pytest.fixture
def data_dir(tmp_path):
    """Separate directory – the autouse fixture from conftest already creates offers.db in the tmp_path root."""
    d = tmp_path / "data"
    d.mkdir()
    return d


def _make_legacy_db(path):
    con = sqlite3.connect(path)
    con.executescript(db.SCHEMA)
    con.execute("INSERT INTO offers (uid, source, title, url, first_seen, last_seen, status) "
                "VALUES ('u1', 'pracuj', 'Analityk', 'https://p/1', '2026-01-01', '2026-01-01', 'applied')")
    con.commit()
    con.close()


def test_legacy_db_is_renamed_and_data_kept(data_dir, monkeypatch):
    monkeypatch.setattr(db, "DB_PATH", data_dir / "offers.db")
    _make_legacy_db(data_dir / "oferty.db")
    (data_dir / "oferty.db-wal").write_bytes(b"")

    db.init()

    rows, total = db_read.query_offers(USER, status="applied")
    result = {
        "db_path": db.DB_PATH,
        "legacy_db_exists": (data_dir / "oferty.db").exists(),
        "legacy_wal_exists": (data_dir / "oferty.db-wal").exists(),
        "applied_titles": [r["title"] for r in rows],
        "applied_total": total,
    }
    expected = {
        "db_path": data_dir / "offers.db",
        "legacy_db_exists": False,
        "legacy_wal_exists": False,
        "applied_titles": ["Analityk"],
        "applied_total": 1,
    }
    assert result == expected


def test_existing_new_db_wins_over_legacy(data_dir, monkeypatch):
    """The old database is left alone when the new one already exists."""
    monkeypatch.setattr(db, "DB_PATH", data_dir / "offers.db")
    db.init()
    db_save.upsert([models.Offer("justjoin", "Nowa", "https://j/1").finalize()])
    _make_legacy_db(data_dir / "oferty.db")

    db.init()

    result = ((data_dir / "oferty.db").exists(), [r["title"] for r in db_read.query_offers(USER, status="all")[0]])
    expected = (True, ["Nowa"])
    assert result == expected


def test_rename_failure_falls_back_to_legacy_name(data_dir, monkeypatch):
    """E.g. the old database is open in another program (Windows blocks the rename)."""
    monkeypatch.setattr(db, "DB_PATH", data_dir / "offers.db")
    _make_legacy_db(data_dir / "oferty.db")

    def locked(self, target):
        raise PermissionError("file in use")
    monkeypatch.setattr(type(data_dir), "rename", locked)

    db.init()

    result = (db.DB_PATH, db_read.query_offers(USER, status="applied")[1])
    expected = (data_dir / "oferty.db", 1)
    assert result == expected
