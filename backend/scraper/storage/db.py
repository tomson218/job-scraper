"""SQLite database: offers (shared by all accounts), each user's statuses / stars / notes, runs, liveness.

Reading offers "as a user sees them" goes through `offers_of(user_id)`: the shared offer columns plus that user's
row of offer_state (no row = status "new", not starred, no note). Writing a user's state goes to offer_state.
"""
from __future__ import annotations

import os
import json
import sqlite3
import threading
from contextlib import contextmanager
from functools import lru_cache
from typing import Iterable, Iterator

from scraper.settings.config import DATA_DIR
from scraper.parsing import models
from scraper.parsing import geo
from scraper.offers import reposts
from scraper.storage import db_pool, offer_cache
from scraper.storage.db_filters import APPLIED_SQL, REMOTE_TAB, build_query
from scraper.storage.db_migrations import (
    LEGACY_OWNER_ID,
    STATE_COLUMNS,
    _migrate_v10,
    _migrate_v11,
    _migrate_v12,
    _migrate_v13,
    _migrate_v2,
    _migrate_v3,
    _migrate_v4,
    _migrate_v5,
    _migrate_v6,
    _migrate_v7,
    _migrate_v8,
    _migrate_v9,
    merge_locations,
)
from scraper.storage.db_schema import NEW_COLUMNS, SCHEMA, SCHEMA_VERSION
from scraper.parsing.detect import CONTRACT_ORDER
from scraper.storage.db_time import ago as _ago, now
from scraper.parsing.models import Offer
from scraper.parsing.textutil import pack, unpack

DB_PATH = DATA_DIR / "offers.db"
#: WAL (default) is the fastest but needs shared memory (the -shm file). In Docker the database lives
#: in a folder mounted from Windows – DELETE is safer there (set in docker-compose.yml).
JOURNAL_MODE = {"wal": "WAL", "delete": "DELETE", "truncate": "TRUNCATE"}.get(
    os.environ.get("JOBS_SQLITE_JOURNAL", "wal").lower(), "WAL")
LEGACY_DB_NAME = "oferty.db"  # database name before v3 – moved automatically on start
_lock = threading.Lock()


#: offers whose page text is kept – so it can be read before an interview even after the offer expires
KEEP_TEXT_STATUSES = ("applied", "interview")
#: longest saved offer text (characters)
MAX_PAGE_TEXT = 60_000

UPDATABLE = ("title", "company", "location", "remote", "salary_min", "salary_max", "salary_currency",
             "salary_period", "salary_text", "salary_month_min", "salary_month_max", "level",
             "published_at", "tags", "url", "dup_key", "contract", "voivodeship", "work_mode", "abroad",
             "company_url", "employment")

#: how many days after its last sighting a "parent" offer still picks up new variants
VARIANT_WINDOW_DAYS = 14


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


def offers_of(user_id: int) -> str:
    """FROM source: offers as `user_id` sees them – named `offers`, so the usual WHERE clauses work on it."""
    shared = ", ".join(f"o.{c}" for c in _offer_columns())
    return (f"(SELECT {shared}, COALESCE(s.status, 'new') AS status, COALESCE(s.starred, 0) AS starred, "
            "COALESCE(s.note, '') AS note, s.status_changed, s.applied_cv, s.rule_applied, s.followup_at, "
            "s.interview_at, s.travel_km, s.travel_min, s.travel_place, s.travel_origin, s.travel_checked "
            f"FROM main.offers o LEFT JOIN offer_state s ON s.uid = o.uid AND s.user_id = {int(user_id)}) AS offers")


def _upsert_state_sql(fields: list[str], *, where: str = "") -> str:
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


#: folder in data/backups/ with the copy made before the per-user migration (never pruned)
BEFORE_V9_BACKUP = "before-per-user-data"


def _has_offers(con: sqlite3.Connection) -> bool:
    return con.execute("SELECT 1 FROM offers LIMIT 1").fetchone() is not None


def _backup_before_v9(con: sqlite3.Connection) -> None:
    """Copy of the whole database before moving everyone's data to user 1 (only when there is data)."""
    if not _has_offers(con):
        return
    folder = DB_PATH.parent / "backups" / BEFORE_V9_BACKUP
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / DB_PATH.name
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
              (11, _migrate_v11), (12, _migrate_v12), (13, _migrate_v13))


def _add_new_columns(con: sqlite3.Connection) -> None:
    have = {r["name"] for r in con.execute("PRAGMA table_info(offers)")}
    for col, typ in NEW_COLUMNS.items():
        if col not in have:
            con.execute(f"ALTER TABLE offers ADD COLUMN {col} {typ}")


def _schema_version(con: sqlite3.Connection) -> int:
    r = con.execute("SELECT value FROM meta WHERE key='schema_version'").fetchone()
    return json.loads(r["value"]) if r else 1


def _migrate(con: sqlite3.Connection, version: int) -> None:
    for target, upgrade in MIGRATIONS:
        if version < target:
            upgrade(con)
    if version < SCHEMA_VERSION:
        con.execute("INSERT INTO meta(key,value) VALUES('schema_version',?) "
                    "ON CONFLICT(key) DO UPDATE SET value=excluded.value", (json.dumps(SCHEMA_VERSION),))


def init() -> None:
    db_pool.close_all()  # the file may be renamed or migrated below
    _offer_columns.cache_clear()
    _rename_legacy_db()
    with _lock, connect() as con:
        con.executescript(SCHEMA)
        _add_new_columns(con)
        con.execute("CREATE INDEX IF NOT EXISTS ix_offers_dupof ON offers(dup_of)")
        con.execute("CREATE INDEX IF NOT EXISTS ix_offers_srcdup ON offers(source, dup_key)")
        con.execute("CREATE INDEX IF NOT EXISTS ix_offers_dupkey ON offers(dup_key)")
        _migrate(con, _schema_version(con))


# ----------------------------------------------------------------- saving
def _main_variant(con: sqlite3.Connection, row: dict, window: str):
    """The saved offer this one is another variant of (same board and dup_key, seen recently), or None."""
    if not row["dup_key"]:
        return None
    return con.execute(
        "SELECT uid, location, keywords FROM offers WHERE source=? AND dup_key=? AND dup_of IS NULL "
        "AND last_seen >= ? ORDER BY first_seen LIMIT 1", (row["source"], row["dup_key"], window)).fetchone()


def is_insertable(column: str) -> bool:
    return column in UPDATABLE or column in ("uid", "source", "keywords")


def _insert(con: sqlite3.Connection, row: dict, ts: str, window: str) -> int:
    """Saves a never-seen offer: 1 when it is new, 0 when it is a variant of a saved one (absorbed by it)."""
    main = _main_variant(con, row, window)
    cols = [c for c in row if is_insertable(c)]
    con.execute(f"INSERT INTO offers ({','.join(cols)}, first_seen, last_seen, dup_of) VALUES "
                f"({','.join('?' * len(cols))}, ?, ?, ?)", (*[row[c] for c in cols], ts, ts, main["uid"] if main else None))
    if main:
        _absorb(con, main["uid"], row, ts)
        return 0
    return 1


def _merged_keywords(saved: str | None, found: Iterable[str]) -> str:
    return ", ".join(sorted({*filter(None, (saved or "").split(", ")), *found}))


def _refresh(con: sqlite3.Connection, o: Offer, row: dict, saved, ts: str) -> None:
    """An offer seen again: the board's values (except an admin's corrections), its phrases, last_seen."""
    sets = ", ".join(_board_update(c) for c in UPDATABLE)
    con.execute(f"UPDATE offers SET {sets}, keywords=?, last_seen=? WHERE uid=?",
                (*[row[c] for c in UPDATABLE], _merged_keywords(saved["keywords"], o.keywords), ts, row["uid"]))
    if saved["dup_of"]:
        _absorb(con, saved["dup_of"], row, ts)


def upsert(offers: Iterable[Offer]) -> int:
    """Saves offers. Returns the number of NEW offers. Does not overwrite statuses and notes.
    Further variants of the same offer (same board, title and company – e.g. another city)
    are saved as "dup_of" the main offer and their locations are appended to it."""
    new = 0
    ts = now()
    window = _ago(VARIANT_WINDOW_DAYS)
    with _lock, connect() as con:
        for o in offers:
            row = o.to_row()
            saved = con.execute("SELECT keywords, dup_of FROM offers WHERE uid=?", (row["uid"],)).fetchone()
            if saved is None:
                new += _insert(con, row, ts, window)
            else:
                _refresh(con, o, row, saved, ts)
    offer_cache.get().catalog_changed()
    return new


def _board_update(column: str) -> str:
    """SET clause of a fetched value: an empty one keeps the saved value, and so does an admin's correction."""
    return (f"{column}=CASE WHEN instr(COALESCE(edited_fields, ''), ',{column},') > 0 THEN {column} "
            f"ELSE COALESCE(NULLIF(?, ''), {column}) END")


def _absorb(con, main_uid: str, row: dict, ts: str) -> None:
    m = con.execute("SELECT location, keywords, contract FROM offers WHERE uid=?", (main_uid,)).fetchone()
    if not m:
        return
    loc = merge_locations([m["location"], row["location"]])
    kws = sorted({*filter(None, (m["keywords"] or "").split(", ")), *filter(None, row["keywords"].split(", "))})
    contracts = sorted({*unpack(m["contract"]), *unpack(row["contract"])}, key=CONTRACT_ORDER.index)
    con.execute("UPDATE offers SET location=?, voivodeship=?, abroad=?, keywords=?, contract=?, last_seen=? WHERE uid=?",
                (loc, pack(geo.voivodeships(loc, models.EXTRA_CITIES)), int(geo.is_abroad(loc, models.EXTRA_CITIES)),
                 ", ".join(kws), pack(contracts), ts, main_uid))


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
    with _lock, connect() as con:
        con.execute("INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                    (key, json.dumps(value, ensure_ascii=False)))


def save_run(started: str, stats: dict) -> None:
    with _lock, connect() as con:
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


#: what a user can change on an offer – their own state, plus the shared employer link
USER_FIELDS = ("status", "starred", "note", "applied_cv", "followup_at", "interview_at")
SHARED_FIELDS = ("company_url",)


def offer_exists(con: sqlite3.Connection, uid: str) -> bool:
    return con.execute("SELECT 1 FROM main.offers WHERE uid=?", (uid,)).fetchone() is not None


def _own_fields(fields: dict) -> dict:
    """The user's own fields; a new status also restarts the follow-up counter."""
    own = {k: v for k, v in fields.items() if k in USER_FIELDS}
    if "status" in own:
        own["status_changed"] = now()
        own.setdefault("followup_at", None)
    return own


def _shared_fields(fields: dict) -> dict:
    return {k: v for k, v in fields.items() if k in SHARED_FIELDS}


def _write_offer(con: sqlite3.Connection, user_id: int, uid: str, own: dict, shared: dict) -> None:
    if own:
        con.execute(_upsert_state_sql(list(own)), (user_id, *own.values(), uid))
    if shared:
        con.execute(f"UPDATE offers SET {', '.join(f'{k}=?' for k in shared)} WHERE uid=?", (*shared.values(), uid))


def update_offer(user_id: int, uid: str, **fields) -> bool:
    """Changes `user_id`'s status / star / note / ... of one offer (company_url is shared by everyone)."""
    own = _own_fields(fields)
    shared = _shared_fields(fields)
    if not (own or shared):
        return False
    with _lock, connect() as con:
        if not offer_exists(con, uid):
            return False
        _write_offer(con, user_id, uid, own, shared)
    if shared:
        offer_cache.get().catalog_changed()
    return True


def _bulk_fields(fields: dict) -> dict:
    return {k: v for k, v in fields.items() if k in ("status", "starred")}


def _with_status_time(fields: dict) -> dict:
    return {**fields, "status_changed": now()} if "status" in fields else fields


def update_many(user_id: int, uids: list[str], **fields) -> int:
    """Status / star of many offers at once (for `user_id`). Returns the number of changed offers."""
    allowed = _bulk_fields(fields)
    if not allowed or not uids:
        return 0
    allowed = _with_status_time(allowed)
    sql = _upsert_state_sql(list(allowed))
    with _lock, connect() as con:
        return sum(con.execute(sql, (user_id, *allowed.values(), uid)).rowcount for uid in uids)


#: longest note added to many offers at once (characters)
MAX_NOTE_APPEND = 500


def is_empty_line(line: str) -> bool:
    return line == ""


def is_empty_selection(uids: list[str]) -> bool:
    return len(uids) == 0


def append_note(user_id: int, uids: list[str], text: str) -> int:
    """Adds `text` as a new line at the end of every offer's note – nothing already written is lost.

    Offers whose note already contains the text (case-insensitive) are skipped, so clicking twice does not
    repeat it. Returns the number of changed offers.
    """
    line = (text or "").strip()[:MAX_NOTE_APPEND]
    if is_empty_line(line) or is_empty_selection(uids):
        return 0
    sql = _upsert_state_sql(["note"], where=" WHERE INSTR(LOWER(offer_state.note), LOWER(excluded.note))=0")
    sql = sql.replace("note=excluded.note", "note=CASE WHEN TRIM(offer_state.note)='' THEN excluded.note "
                                            "ELSE RTRIM(offer_state.note) || char(10) || excluded.note END")
    n = 0
    with _lock, connect() as con:
        for uid in uids:
            n += con.execute(sql, (user_id, line, uid)).rowcount
    return n


# ----------------------------------------------------------------- liveness
#: someone applied to the offer – its page text is worth keeping
_KEEP_TEXT_SQL = ("EXISTS (SELECT 1 FROM offer_state s WHERE s.uid = offers.uid AND s.status IN "
                  f"({','.join(repr(s) for s in KEEP_TEXT_STATUSES)}))")
#: every account rejected or hid the offer (with no accounts yet, nobody has)
_DROPPED_BY_ALL_SQL = ("(SELECT COUNT(*) FROM offer_state s WHERE s.uid = offers.uid AND s.status IN ('rejected','hidden'))"
                       " >= MAX(1, (SELECT COUNT(*) FROM users))")
_STARRED_BY_ANYONE_SQL = "EXISTS (SELECT 1 FROM offer_state s WHERE s.uid = offers.uid AND s.starred = 1)"


def offers_to_check(hours: float, limit: int, uids: list[str] | None = None) -> list[dict]:
    """Offers due for a liveness check (shared by all accounts); offers someone applied to without saved text are
    always due (to save the text). `keep_text` = someone applied, so the page text should be saved."""
    cols = f"uid, source, url, title, {_KEEP_TEXT_SQL} AS keep_text, page_text_at"
    with connect() as con:
        if uids:
            ph = ",".join("?" * len(uids))
            rows = con.execute(f"SELECT {cols} FROM offers WHERE uid IN ({ph})", uids).fetchall()
        else:
            rows = con.execute(
                f"SELECT {cols} FROM offers WHERE dup_of IS NULL "
                f"AND NOT {_DROPPED_BY_ALL_SQL} AND COALESCE(alive,'') != 'dead' "
                "AND (alive_checked IS NULL OR alive_checked < ? OR (alive='unknown' AND alive_checked < ?) "
                f"     OR ({_KEEP_TEXT_SQL} AND page_text_at IS NULL)) "
                f"ORDER BY ({_KEEP_TEXT_SQL} AND page_text_at IS NULL) DESC, "
                f"alive_checked IS NOT NULL, alive_checked, {_STARRED_BY_ANYONE_SQL} DESC, first_seen DESC LIMIT ?",
                (_ago(hours / 24), _ago(hours / 24 / 4), limit)).fetchall()
        return [dict(r) for r in rows]


def offers_found_since(user_id: int, ts: str) -> list[dict]:
    """New offers of one fetch (first seen at or after ts), without duplicates and those `user_id` dropped."""
    with connect() as con:
        rows = con.execute(f"SELECT * FROM {offers_of(user_id)} WHERE dup_of IS NULL AND first_seen >= ? "
                           "AND status NOT IN ('rejected','hidden') ORDER BY first_seen DESC", (ts,)).fetchall()
        return [dict(r) for r in rows]


def save_page_text(uid: str, text: str) -> bool:
    """Saves the offer page text once (the first successful read is kept – later the offer may be gone)."""
    clean = (text or "").strip()[:MAX_PAGE_TEXT]
    if not clean:
        return False
    with _lock, connect() as con:
        cur = con.execute("UPDATE offers SET page_text=?, page_text_at=? WHERE uid=? AND page_text_at IS NULL",
                          (clean, now(), uid))
    saved = cur.rowcount > 0
    if saved:
        offer_cache.get().catalog_changed()
    return saved


def get_page_text(uid: str) -> dict | None:
    """{'text', 'saved_at'} or None when the offer has no saved text."""
    with connect() as con:
        r = con.execute("SELECT page_text, page_text_at FROM offers WHERE uid=? AND page_text_at IS NOT NULL",
                        (uid,)).fetchone()
        return {"text": r["page_text"], "saved_at": r["page_text_at"]} if r else None


def offers_for_travel(user_id: int, origin: str, limit: int, uids: list[str] | None = None) -> list[dict]:
    """Offers to compute `user_id`'s commute for: with a location, not abroad-only, not yet computed from this home."""
    with connect() as con:
        if uids:
            ph = ",".join("?" * len(uids))
            rows = con.execute(f"SELECT uid, location FROM offers WHERE uid IN ({ph})", uids).fetchall()
        else:
            rows = con.execute(
                f"SELECT uid, location FROM {offers_of(user_id)} WHERE dup_of IS NULL "
                "AND status NOT IN ('rejected','hidden') "
                "AND COALESCE(location,'') != '' AND COALESCE(abroad,0)=0 AND COALESCE(travel_origin,'') != ? "
                "ORDER BY starred DESC, first_seen DESC LIMIT ?", (origin, limit)).fetchall()
        return [dict(r) for r in rows]


def save_travel(user_id: int, uid: str, origin: str, km: float | None, minutes: float | None, place: str) -> None:
    """`user_id`'s commute to the offer (it depends on their home)."""
    fields = ["travel_km", "travel_min", "travel_place", "travel_origin", "travel_checked"]
    with _lock, connect() as con:
        con.execute(_upsert_state_sql(fields), (user_id, km, minutes, place, origin, now(), uid))
    offer_cache.get().user_changed(user_id)


def dead_urls() -> list[str]:
    """URLs of the offers found expired (for the Redis cache of expired offers)."""
    with connect() as con:
        return [r["url"] for r in con.execute("SELECT url FROM offers WHERE alive='dead' AND url != ''")]


def save_alive(uid: str, state: str, note: str = "", req_years=None, page_skills: list[str] | None = None,
               content_flags: list[str] | None = None, company_url: str = "", english: str | None = None,
               employment: list[str] | None = None) -> None:
    """Liveness check result. content_flags / english = None -> content not read (the previous value stays).
    `employment` read from the page fills the employment type only when the listing did not state it."""
    with _lock, connect() as con:
        con.execute("UPDATE offers SET alive=?, alive_note=?, alive_checked=?, "
                    "req_years=COALESCE(?, req_years), page_skills=COALESCE(NULLIF(?, ''), page_skills), "
                    "content_flags=COALESCE(?, content_flags), english=COALESCE(?, english), "
                    "company_url=CASE WHEN COALESCE(company_url,'')='' THEN ? ELSE company_url END, "
                    "employment=CASE WHEN COALESCE(employment,'')='' THEN ? ELSE employment END WHERE uid=?",
                    (state, note, now(), req_years, ", ".join(page_skills or []),
                     None if content_flags is None else ", ".join(content_flags), english,
                     company_url or "", pack(employment or []), uid))
    offer_cache.get().catalog_changed()


# ----------------------------------------------------------------- reading


def query_offers(user_id: int, *, limit: int = 300, offset: int = 0, **filters) -> tuple[list[dict], int]:
    """A page of offers as `user_id` sees them and the total number of matches; `filters` as in build_query."""
    where, args, order = build_query(**filters)
    sql_where = ("WHERE " + " AND ".join(where)) if where else ""
    source = offers_of(user_id)
    with connect() as con:
        total = con.execute(f"SELECT COUNT(*) FROM {source} {sql_where}", args).fetchone()[0]
        rows = con.execute(f"SELECT * FROM {source} {sql_where} ORDER BY {order} LIMIT ? OFFSET ?",
                           (*args, limit, offset)).fetchall()
        offers = [dict(r) for r in rows]
        _attach_related(con, user_id, offers)
    return offers, total


#: most values in one SQL "IN (...)"
_CHUNK = 500


def _chunks(values: list) -> list[list]:
    return [values[i:i + _CHUNK] for i in range(0, len(values), _CHUNK)]


def _copies_by_key(con: sqlite3.Connection, user_id: int, offers: list[dict]) -> dict[str, list]:
    """Every main offer sharing a dup_key with the page's offers (the same offer on other boards, reposts)."""
    copies: dict[str, list] = {}
    for chunk in _chunks(list({o["dup_key"] for o in offers if o["dup_key"]})):
        for r in con.execute(f"SELECT dup_key, source, url, location, status, applied_cv, alive, first_seen, last_seen "
                             f"FROM {offers_of(user_id)} WHERE dup_of IS NULL "
                             f"AND dup_key IN ({','.join('?' * len(chunk))})", chunk):
            copies.setdefault(r["dup_key"], []).append(dict(r))
    return copies


def _variant_counts(con: sqlite3.Connection, offers: list[dict]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for chunk in _chunks([o["uid"] for o in offers]):
        for r in con.execute(f"SELECT dup_of, COUNT(*) n FROM offers WHERE dup_of IN ({','.join('?' * len(chunk))}) "
                             f"GROUP BY dup_of", chunk):
            counts[r["dup_of"]] = r["n"]
    return counts


def is_other_board(copy: dict, offer: dict) -> bool:
    return copy["source"] != offer["source"]


def _also_on(offer: dict, copies: list[dict]) -> list[dict]:
    """The other boards listing the offer, each once."""
    seen, also = set(), []
    for d in copies:
        if is_other_board(d, offer) and d["source"] not in seen:
            seen.add(d["source"])
            also.append({"source": d["source"], "url": d["url"]})
    return also


def _attach_related(con, user_id: int, offers: list[dict]) -> None:
    """Where else the same offer is listed (other boards), whether it is a repost, how many variants were collapsed."""
    copies_by_key = _copies_by_key(con, user_id, offers)
    variants = _variant_counts(con, offers)
    for o in offers:
        copies = copies_by_key.get(o["dup_key"], [])
        o["also_on"] = _also_on(o, copies)
        o["repost"] = reposts.find(o, copies)
        o["variants"] = variants.get(o["uid"], 0)


def followup_count(user_id: int, days: int) -> int:
    """How many of `user_id`'s applied offers have waited longer than `days` days without a reply / reminder."""
    with connect() as con:
        return con.execute(f"SELECT COUNT(*) FROM {offers_of(user_id)} WHERE dup_of IS NULL AND status='applied' "
                           "AND COALESCE(followup_at, status_changed, first_seen) < ?", (_ago(days),)).fetchone()[0]


def stats(user_id: int) -> dict:
    """Counters of the panel as `user_id` sees the offers."""
    src = offers_of(user_id)
    with connect() as con:
        by_status = {r[0]: r[1] for r in con.execute(
            f"SELECT status, COUNT(*) FROM {src} WHERE dup_of IS NULL GROUP BY status")}
        by_source = {r[0]: r[1] for r in con.execute(
            f"SELECT source, COUNT(*) FROM {src} WHERE dup_of IS NULL AND status NOT IN ('rejected','hidden') "
            "GROUP BY source")}
        starred = con.execute(f"SELECT COUNT(*) FROM {src} WHERE dup_of IS NULL AND starred=1").fetchone()[0]
        total = con.execute("SELECT COUNT(*) FROM offers WHERE dup_of IS NULL").fetchone()[0]
        dead = con.execute(f"SELECT COUNT(*) FROM {src} WHERE dup_of IS NULL AND alive='dead' "
                           "AND status NOT IN ('rejected','hidden')").fetchone()[0]
        variants = con.execute("SELECT COUNT(*) FROM offers WHERE dup_of IS NOT NULL").fetchone()[0]
        remote = con.execute(
            f"SELECT COUNT(*) FROM {src} WHERE dup_of IS NULL AND {REMOTE_TAB} AND NOT {APPLIED_SQL}").fetchone()[0]
        by_voi: dict[str, int] = {}
        for (v,) in con.execute(
                f"SELECT voivodeship FROM {src} WHERE dup_of IS NULL AND status NOT IN ('rejected','hidden')"):
            for x in unpack(v):
                by_voi[x] = by_voi.get(x, 0) + 1
    return {"by_status": by_status, "by_source": by_source, "starred": starred, "total": total,
            "dead": dead, "variants": variants, "by_voivodeship": by_voi, "remote": remote}
