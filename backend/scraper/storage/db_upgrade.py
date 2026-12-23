"""Upgrading an older database: the migrations of every schema version, run in order on start (db.init)."""
from __future__ import annotations

import json
import sqlite3
from pathlib import Path

from scraper.storage.db_migrate_categories import migrate_v15
from scraper.storage.db_migrate_google import migrate_v17
from scraper.storage.db_migrate_rejected import migrate_v16
from scraper.storage.db_migrations import (
    _migrate_v2,
    _migrate_v3,
    _migrate_v4,
    _migrate_v5,
    _migrate_v6,
    _migrate_v7,
    _migrate_v8,
)
from scraper.storage.db_migrations_accounts import (
    _migrate_v9,
    _migrate_v10,
    _migrate_v11,
    _migrate_v12,
    _migrate_v13,
    _migrate_v14,
)
from scraper.storage.db_schema import NEW_COLUMNS, SCHEMA_VERSION

#: folder in data/backups/ with the copy made before the per-user migration (never pruned)
BEFORE_V9_BACKUP = "before-per-user-data"


def _has_offers(con: sqlite3.Connection) -> bool:
    return con.execute("SELECT 1 FROM offers LIMIT 1").fetchone() is not None


def _backup_before_v9(con: sqlite3.Connection) -> None:
    """Copy of the whole database before moving everyone's data to user 1 (only when there is data)."""
    if not _has_offers(con):
        return
    path = Path(con.execute("PRAGMA database_list").fetchone()["file"])
    folder = path.parent / "backups" / BEFORE_V9_BACKUP
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / path.name
    if target.exists():
        return
    copy = sqlite3.connect(target)
    try:
        con.commit()  # backup() waits for the write lock – an open transaction would hang it forever
        con.backup(copy)
    finally:
        copy.close()


def _migrate_v9_with_backup(con: sqlite3.Connection) -> None:
    _backup_before_v9(con)
    _migrate_v9(con)


#: (version, upgrade to it) – run in order for every version newer than the database's
MIGRATIONS = ((2, _migrate_v2), (3, _migrate_v3), (4, _migrate_v4), (5, _migrate_v5), (6, _migrate_v6),
              (7, _migrate_v7), (8, _migrate_v8), (9, _migrate_v9_with_backup), (10, _migrate_v10),
              (11, _migrate_v11), (12, _migrate_v12), (13, _migrate_v13), (14, _migrate_v14),
              (15, migrate_v15), (16, migrate_v16), (17, migrate_v17))


def add_new_columns(con: sqlite3.Connection) -> None:
    have = {r["name"] for r in con.execute("PRAGMA table_info(offers)")}
    for col, typ in NEW_COLUMNS.items():
        if col not in have:
            con.execute(f"ALTER TABLE offers ADD COLUMN {col} {typ}")


def schema_version(con: sqlite3.Connection) -> int:
    r = con.execute("SELECT value FROM meta WHERE key='schema_version'").fetchone()
    return json.loads(r["value"]) if r else 1


def migrate(con: sqlite3.Connection, version: int) -> None:
    for target, upgrade in MIGRATIONS:
        if version < target:
            upgrade(con)
    if version < SCHEMA_VERSION:
        con.execute("INSERT INTO meta(key,value) VALUES('schema_version',?) "
                    "ON CONFLICT(key) DO UPDATE SET value=excluded.value", (json.dumps(SCHEMA_VERSION),))
