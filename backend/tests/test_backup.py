"""Dated backups of the database and settings, made before each fetch."""
from __future__ import annotations

from conftest import USER

import sqlite3
from contextlib import closing

from scraper.storage import backup, db
from scraper.settings import config, settings_store
from scraper.parsing.models import Offer
from scraper.jobs.runner import Runner


def offer() -> Offer:
    return Offer(source="olx", title="Data Analyst", company="ACME", url="https://example.com/1")


def count_offers(path) -> int:
    with closing(sqlite3.connect(path)) as con:
        return con.execute("SELECT COUNT(*) FROM offers").fetchone()[0]


def backup_names(root) -> list[str]:
    return sorted(path.name for path in (root / "backups").iterdir())


def test_backup_contains_the_offers_and_the_settings(seed):
    seed(offer())
    settings_store.save(USER, {"keywords": ["Python"]})

    folder = backup.create()

    result = (count_offers(folder / "offers.db"), (folder / "config.json").read_text(encoding="utf-8"))
    expected = (1, config.USER_PATH.read_text(encoding="utf-8"))
    assert result == expected


def test_only_the_newest_backups_are_kept(isolated_storage):
    made = [backup.create().name for _ in range(backup.KEEP + 2)]

    result = backup_names(isolated_storage)

    expected = sorted(made)[-backup.KEEP:]
    assert result == expected


def test_other_folders_in_backups_are_never_deleted(isolated_storage):
    own = isolated_storage / "backups" / "2020-before-cleanup"
    own.mkdir(parents=True)

    for _ in range(backup.KEEP + 1):
        backup.create()

    result = own.exists()
    expected = True
    assert result == expected


def test_nothing_is_made_when_there_is_no_data(monkeypatch, tmp_path):
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "missing.db")

    result = backup.create()

    expected = None
    assert result == expected


def test_failed_copy_leaves_no_backup_and_keeps_the_older_ones(monkeypatch, isolated_storage):
    older = backup.create().name
    db.DB_PATH.write_bytes(b"this is not a database" * 100)

    try:
        backup.create()
    except sqlite3.DatabaseError:
        pass

    result = backup_names(isolated_storage)
    expected = [older]
    assert result == expected


def test_runner_makes_a_backup_before_the_fetch(monkeypatch, isolated_storage):
    monkeypatch.setattr("scraper.jobs.runner.ALL", [])

    Runner().run(check_alive=False)

    result = len(backup_names(isolated_storage))
    expected = 1
    assert result == expected


def test_fetch_goes_on_when_the_backup_fails(monkeypatch):
    def fail():
        raise OSError("disk full")

    monkeypatch.setattr("scraper.jobs.runner.ALL", [])
    monkeypatch.setattr(backup, "create", fail)
    runner = Runner()

    runner.run(check_alive=False)

    result = [any("Backup: error – disk full" in line for line in runner.log_lines), runner.log_lines[-1][-5:]]
    expected = [True, "Done."]
    assert result == expected
