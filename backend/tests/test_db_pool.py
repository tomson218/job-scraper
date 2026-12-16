"""Connections kept open between requests (JOBS_SQLITE_KEEP_OPEN=1 in Docker): reused, capped, always consistent."""
from __future__ import annotations

import pytest

from scraper.storage import db, db_pool


@pytest.fixture
def keep_open(monkeypatch):
    monkeypatch.setenv("JOBS_SQLITE_KEEP_OPEN", "1")
    db_pool.close_all()
    yield
    db_pool.close_all()


def test_a_kept_connection_is_used_again_by_the_next_request(keep_open):
    with db.connect() as con:
        first = id(con)
    with db.connect() as con:
        second = id(con)

    result = (first == second, db_pool.idle_count())
    expected = (True, 1)
    assert result == expected


def test_what_one_request_wrote_the_next_one_reads(keep_open):
    with db.connect() as con:
        con.execute("INSERT INTO meta(key, value) VALUES ('pool', 'written')")

    with db.connect() as con:
        result = con.execute("SELECT value FROM meta WHERE key='pool'").fetchone()[0]

    expected = "written"
    assert result == expected


def test_a_failed_request_leaves_nothing_behind_in_the_kept_connection(keep_open):
    with pytest.raises(RuntimeError), db.connect() as con:
        con.execute("INSERT INTO meta(key, value) VALUES ('pool', 'half-done')")
        raise RuntimeError("the request failed")

    with db.connect() as con:
        result = con.execute("SELECT COUNT(*) FROM meta WHERE key='pool'").fetchone()[0]

    expected = 0
    assert result == expected


def test_no_more_than_the_pool_size_stays_open(keep_open):
    opened = [db.connect() for _ in range(db_pool.POOL_SIZE + 3)]
    [c.__enter__() for c in opened]
    [c.__exit__(None, None, None) for c in opened]

    result = db_pool.idle_count()

    expected = db_pool.POOL_SIZE
    assert result == expected


def test_without_the_setting_every_connection_is_closed(monkeypatch):
    monkeypatch.delenv("JOBS_SQLITE_KEEP_OPEN", raising=False)
    with db.connect():
        pass

    result = db_pool.idle_count()

    expected = 0
    assert result == expected
