"""Plik bazy: automatyczna zmiana nazwy data/oferty.db -> data/offers.db (v3)."""
import sqlite3

import pytest

from scraper import db, models


@pytest.fixture
def data_dir(tmp_path):
    """Osobny katalog – autouse fixture z conftest tworzy już offers.db w głównym tmp_path."""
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
    assert db.DB_PATH == data_dir / "offers.db"
    assert not (data_dir / "oferty.db").exists() and not (data_dir / "oferty.db-wal").exists()
    rows, total = db.query_offers(status="applied")
    assert total == 1 and rows[0]["title"] == "Analityk", "statusy i oferty przeniesione"


def test_existing_new_db_wins_over_legacy(data_dir, monkeypatch):
    monkeypatch.setattr(db, "DB_PATH", data_dir / "offers.db")
    db.init()
    db.upsert([models.Offer("justjoin", "Nowa", "https://j/1").finalize()])
    _make_legacy_db(data_dir / "oferty.db")
    db.init()
    assert (data_dir / "oferty.db").exists(), "starej bazy nie ruszamy, gdy nowa już jest"
    assert [r["title"] for r in db.query_offers(status="all")[0]] == ["Nowa"]


def test_rename_failure_falls_back_to_legacy_name(data_dir, monkeypatch):
    """Np. stara baza otwarta w innym programie (Windows blokuje zmianę nazwy)."""
    monkeypatch.setattr(db, "DB_PATH", data_dir / "offers.db")
    _make_legacy_db(data_dir / "oferty.db")

    def locked(self, target):
        raise PermissionError("file in use")
    monkeypatch.setattr(type(data_dir), "rename", locked)
    db.init()
    assert db.DB_PATH == data_dir / "oferty.db"
    assert db.query_offers(status="applied")[1] == 1
