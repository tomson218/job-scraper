"""SQLite database: offers (shared by all accounts), each user's statuses / stars / notes, runs, liveness.

Reading offers "as a user sees them" goes through `offers_of(user_id)`: the shared offer columns plus that user's
row of offer_state (no row = status "new", not starred, no note). Writing a user's state goes to offer_state.

The rest of the storage is split by job: db_save (fetched offers), db_state (a user's changes), db_checks (online
check, commute), db_read (lists and counters), db_upgrade (migrations).
"""
from __future__ import annotations

import os
import json
import sqlite3
import threading
from contextlib import contextmanager
from functools import lru_cache
from typing import Iterator

from scraper.settings.config import DATA_DIR
from scraper.parsing import geo
from scraper.storage import db_pool, db_upgrade, offer_cache
from scraper.storage.db_migrations_accounts import LEGACY_OWNER_ID, STATE_COLUMNS
from scraper.storage.db_schema import SCHEMA
from scraper.storage.db_time import now

DB_PATH = DATA_DIR / "offers.db"
#: WAL (default) is the fastest but needs shared memory (the -shm file). In Docker the database lives
#: in a folder mounted from Windows – DELETE is safer there (set in docker-compose.yml).
JOURNAL_MODE = {"wal": "WAL", "delete": "DELETE", "truncate": "TRUNCATE"}.get(
    os.environ.get("JOBS_SQLITE_JOURNAL", "wal").lower(), "WAL")
LEGACY_DB_NAME = "oferty.db"  # database name before v3 – moved automatically on start
#: one writer at a time (SQLite allows one; waiting here beats "database is locked")
write_lock = threading.Lock()


def _pnorm(s) -> str:
    """Lower case without Polish characters, padded with spaces – for "contains word" comparisons in SQL and Python."""
    return f" {geo.norm(s or '')} "


def text_has(text: str, needle: str) -> bool:
    """Whether `text` contains the phrase `needle` (case- and diacritics-insensitive; matched from the start of a word)."""
    n = geo.norm(needle)
    return bool(n) and f" {n}" in _pnorm(text)


def _open() -> sqlite3.Connection:
    con = sqlite3.connect(DB_PATH, timeout=30, check_same_thread=False)
    try:
        con.row_factory = sqlite3.Row
        con.create_function("pnorm", 1, _pnorm, deterministic=True)
        con.execute(f"PRAGMA journal_mode={JOURNAL_MODE}")
    except sqlite3.Error:
        con.close()
        raise
    return con


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    """`with connect() as con:` – commit (or rollback on exception), then close the connection – or, with
    JOBS_SQLITE_KEEP_OPEN=1 (Docker), keep it open for the next request together with its page cache (db_pool).

    A bare `with sqlite3.connect(...)` only commits – the connection stayed open until GC.
    """
    path, keep = DB_PATH, db_pool.is_enabled()
    con = db_pool.take(path, _open) if keep else _open()
    try:
        with con:
            yield con
    finally:
        if keep:
            db_pool.give_back(path, con)
        else:
            con.close()


@lru_cache(maxsize=1)
def _offer_columns() -> tuple[str, ...]:
    """Columns of `offers` that are shared offer data (not the pre-version-9 per-user columns)."""
    with connect() as con:
        names = [r["name"] for r in con.execute("PRAGMA main.table_info(offers)")]
    return tuple(n for n in names if n not in STATE_COLUMNS)


#: the status an account sees: an offer gone from its job board shows as "expired" unless the account applied to it
#: (or has an interview) or already rejected / hid it; when the offer comes back online the stored status shows again
EXPIRED_STATUS_SQL = ("CASE WHEN o.alive = 'dead' AND COALESCE(s.status, 'new') IN ('new', 'interesting') "
                      "THEN 'expired' ELSE COALESCE(s.status, 'new') END")


def offers_of(user_id: int) -> str:
    """FROM source: offers as `user_id` sees them – named `offers`, so the usual WHERE clauses work on it."""
    shared = ", ".join(f"o.{c}" for c in _offer_columns())
    return (f"(SELECT {shared}, {EXPIRED_STATUS_SQL} AS status, COALESCE(s.starred, 0) AS starred, "
            "COALESCE(s.note, '') AS note, s.status_changed, s.applied_cv, s.rule_applied, s.followup_at, "
            "s.interview_at, s.travel_km, s.travel_min, s.travel_place, s.travel_origin, s.travel_checked "
            f"FROM main.offers o LEFT JOIN offer_state s ON s.uid = o.uid AND s.user_id = {int(user_id)}) AS offers")


def upsert_state_sql(fields: list[str], *, where: str = "") -> str:
    """INSERT into offer_state for (user_id, uid) or UPDATE the given fields; only for offers that exist."""
    cols = ", ".join(fields)
    marks = ", ".join("?" * len(fields))
    sets = ", ".join(f"{f}=excluded.{f}" for f in fields)
    return (f"INSERT INTO offer_state(user_id, uid, {cols}) SELECT ?, uid, {marks} FROM main.offers WHERE uid=? "
            f"ON CONFLICT(user_id, uid) DO UPDATE SET {sets}{where}")


def _with_suffix(path, suffix: str):
    return path.with_name(path.name + suffix)


def is_legacy_move_needed(legacy) -> bool:
    return legacy.exists() and not DB_PATH.exists()


def _move_db_files(src, dst, suffixes, moved: list[str]) -> None:
    """Renames src(+suffix) -> dst(+suffix) for the files that exist; `moved` collects what was done so far."""
    for suffix in suffixes:
        if _with_suffix(src, suffix).exists():
            _with_suffix(src, suffix).rename(_with_suffix(dst, suffix))
            moved.append(suffix)


def _rename_legacy_db() -> None:
    """data/oferty.db (+ -wal, -shm) -> data/offers.db, if the new database does not exist yet."""
    global DB_PATH
    legacy = DB_PATH.with_name(LEGACY_DB_NAME)
    if not is_legacy_move_needed(legacy):
        return
    moved: list[str] = []
    try:
        _move_db_files(legacy, DB_PATH, ("", "-wal", "-shm"), moved)
    except OSError as e:  # e.g. old database open in another program – keep the old name
        _move_db_files(DB_PATH, legacy, list(moved), [])
        print(f"Could not rename {legacy.name} to {DB_PATH.name} ({e}); using the old file name.", flush=True)
        DB_PATH = legacy


def init() -> None:
    db_pool.close_all()  # the file may be renamed or migrated below
    _offer_columns.cache_clear()
    _rename_legacy_db()
    with write_lock, connect() as con:
        con.executescript(SCHEMA)
        db_upgrade.add_new_columns(con)
        con.execute("CREATE INDEX IF NOT EXISTS ix_offers_dupof ON offers(dup_of)")
        con.execute("CREATE INDEX IF NOT EXISTS ix_offers_srcdup ON offers(source, dup_key)")
        con.execute("CREATE INDEX IF NOT EXISTS ix_offers_dupkey ON offers(dup_key)")
        db_upgrade.migrate(con, db_upgrade.schema_version(con))
        con.execute("CREATE INDEX IF NOT EXISTS ix_offers_category ON offers(category, subcategory)")


def last_seen_at(user_id: int) -> str:
    """When `user_id` last clicked "mark as reviewed" (the "New" tab shows offers found after it).
    User 1 inherits the marker saved before accounts existed."""
    own = get_meta(f"last_seen_at:{int(user_id)}")
    if own is not None:
        return own
    return (get_meta("last_seen_at", "") or "") if user_id == LEGACY_OWNER_ID else ""


def mark_seen(user_id: int) -> str:
    ts = now()
    set_meta(f"last_seen_at:{int(user_id)}", ts)
    return ts


def get_meta(key: str, default=None):
    with connect() as con:
        r = con.execute("SELECT value FROM meta WHERE key=?", (key,)).fetchone()
        return json.loads(r["value"]) if r else default


def set_meta(key: str, value) -> None:
    with write_lock, connect() as con:
        con.execute("INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                    (key, json.dumps(value, ensure_ascii=False)))


def save_run(started: str, stats: dict) -> None:
    with write_lock, connect() as con:
        con.execute("INSERT INTO runs(started, finished, stats) VALUES (?,?,?)",
                    (started, now(), json.dumps(stats, ensure_ascii=False)))
        con.execute("DELETE FROM runs WHERE id NOT IN (SELECT id FROM runs ORDER BY id DESC LIMIT 50)")
    offer_cache.get().catalog_changed()  # the panel metadata lists the recent runs


def last_runs(n: int = 10) -> list[dict]:
    with connect() as con:
        rows = con.execute("SELECT * FROM runs ORDER BY id DESC LIMIT ?", (n,)).fetchall()
        return [{**dict(r), "stats": json.loads(r["stats"] or "{}")} for r in rows]


def get_offer(user_id: int, uid: str) -> dict | None:
    """The offer as `user_id` sees it (with their status, star, note...)."""
    with connect() as con:
        r = con.execute(f"SELECT * FROM {offers_of(user_id)} WHERE uid=?", (uid,)).fetchone()
        return dict(r) if r else None
