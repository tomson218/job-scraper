"""SQLite database: offers, statuses, notes, run history, offer liveness."""
from __future__ import annotations

import hashlib
import os
import json
import sqlite3
import threading
from datetime import datetime, timedelta, timezone
from contextlib import contextmanager
from typing import Iterable, Iterator

from .config import DATA_DIR
from .models import Offer, canonical_url, detect_contracts, pack, unpack, CONTRACT_ORDER
from . import english, geo, models

DB_PATH = DATA_DIR / "offers.db"
#: WAL (default) is the fastest but needs shared memory (the -shm file). In Docker the database lives
#: in a folder mounted from Windows – DELETE is safer there (set in docker-compose.yml).
JOURNAL_MODE = {"wal": "WAL", "delete": "DELETE", "truncate": "TRUNCATE"}.get(
    os.environ.get("JOBS_SQLITE_JOURNAL", "wal").lower(), "WAL")
LEGACY_DB_NAME = "oferty.db"  # database name before v3 – moved automatically on start
_lock = threading.Lock()
SCHEMA_VERSION = 5

SCHEMA = """
CREATE TABLE IF NOT EXISTS offers (
    uid TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    title TEXT NOT NULL,
    company TEXT,
    location TEXT,
    remote INTEGER DEFAULT 0,
    salary_min REAL, salary_max REAL,
    salary_currency TEXT, salary_period TEXT, salary_text TEXT,
    salary_month_min REAL, salary_month_max REAL,
    level TEXT,
    published_at TEXT,
    tags TEXT,
    keywords TEXT,
    url TEXT NOT NULL,
    dup_key TEXT,
    first_seen TEXT NOT NULL,
    last_seen TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',      -- new / interesting / applied / interview / rejected / hidden
    starred INTEGER NOT NULL DEFAULT 0,
    note TEXT DEFAULT '',
    status_changed TEXT
);
CREATE INDEX IF NOT EXISTS ix_offers_seen ON offers(first_seen);
CREATE INDEX IF NOT EXISTS ix_offers_dup ON offers(dup_key);
CREATE INDEX IF NOT EXISTS ix_offers_status ON offers(status);

CREATE TABLE IF NOT EXISTS runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started TEXT, finished TEXT,
    stats TEXT          -- JSON: {source: {found, new, error}}
);

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);

-- co zmieniły reguły automatyczne (do „Cofnij ostatnie zastosowanie reguł”)
CREATE TABLE IF NOT EXISTS rule_log (
    batch INTEGER NOT NULL,
    uid TEXT NOT NULL,
    rule TEXT,
    prev_status TEXT, prev_starred INTEGER, prev_rule TEXT,
    new_status TEXT, new_starred INTEGER,
    ts TEXT
);
CREATE INDEX IF NOT EXISTS ix_rule_log_batch ON rule_log(batch);

-- dojazd: współrzędne miejsc (Nominatim) i trasy z domu (OSRM) – żeby nie pytać dwa razy o to samo
CREATE TABLE IF NOT EXISTS geocache (query TEXT PRIMARY KEY, lat REAL, lon REAL, found INTEGER, ts TEXT);
CREATE TABLE IF NOT EXISTS routecache (key TEXT PRIMARY KEY, km REAL, minutes REAL, ts TEXT);
"""

# columns added in version 2 (ALTER TABLE for existing databases)
NEW_COLUMNS = {
    "contract": "TEXT DEFAULT ''",        # ',uop,b2b,'
    "voivodeship": "TEXT DEFAULT ''",     # ',malopolskie,slaskie,'
    "dup_of": "TEXT",                     # uid of the "parent" offer if this is a variant of the same offer (different city order)
    "alive": "TEXT",                      # ok / dead / unknown / NULL = not checked
    "alive_checked": "TEXT",
    "alive_note": "TEXT",
    "req_years": "REAL",                  # required years of experience (from the offer page)
    "page_skills": "TEXT",                # technologies found in the offer content
    "applied_cv": "TEXT",                 # id of the CV profile used to apply (the "Apply with CV" button)
    # version 3
    "work_mode": "TEXT DEFAULT ''",       # remote / hybrid / office / ''
    "abroad": "INTEGER DEFAULT 0",        # 1 = location abroad only (e.g. 'Zdalnie, Lisbon')
    "company_url": "TEXT DEFAULT ''",     # offer / application on the employer's site
    "content_flags": "TEXT DEFAULT ''",   # excluding phrases found in the offer content (during the liveness check)
    "rule_applied": "TEXT",               # id of the rule that changed the offer (NULL = untouched by rules)
    "followup_at": "TEXT",                # when a reminder (follow-up) was sent after applying
    "travel_km": "REAL",                  # car commute from home to the nearest workplace from the offer
    "travel_min": "REAL",
    "travel_place": "TEXT",               # destination of the computation (e.g. 'Wola, Warszawa')
    "travel_origin": "TEXT",              # home coordinates used for the computation (home changed = compute again)
    "travel_checked": "TEXT",
    # version 4
    "page_text": "TEXT",                  # visible text of the offer page, saved once the user applied (offers expire)
    "page_text_at": "TEXT",
    # version 5
    "english": "TEXT",                    # required English: a / b / c (A1-A2, B1-B2, C1-C2), '' = not stated,
                                          # NULL = the offer page has not been read yet
}

#: offers whose page text is kept – so it can be read before an interview even after the offer expires
KEEP_TEXT_STATUSES = ("applied", "interview")
#: longest saved offer text (characters)
MAX_PAGE_TEXT = 60_000

UPDATABLE = ("title", "company", "location", "remote", "salary_min", "salary_max", "salary_currency",
             "salary_period", "salary_text", "salary_month_min", "salary_month_max", "level",
             "published_at", "tags", "url", "dup_key", "contract", "voivodeship", "work_mode", "abroad",
             "company_url")

#: how many days after its last sighting a "parent" offer still picks up new variants
VARIANT_WINDOW_DAYS = 14


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _ago(days: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat(timespec="seconds")


def _pnorm(s) -> str:
    """Lower case without Polish characters, padded with spaces – for "contains word" comparisons in SQL and Python."""
    return f" {geo.norm(s or '')} "


def text_has(text: str, needle: str) -> bool:
    """Whether `text` contains the phrase `needle` (case- and diacritics-insensitive; matched from the start of a word)."""
    n = geo.norm(needle)
    return bool(n) and f" {n}" in _pnorm(text)


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    """`with connect() as con:` – commit (or rollback on exception) and always close the connection.

    A bare `with sqlite3.connect(...)` only commits – the connection stayed open until GC.
    """
    con = sqlite3.connect(DB_PATH, timeout=30, check_same_thread=False)
    try:
        con.row_factory = sqlite3.Row
        con.create_function("pnorm", 1, _pnorm, deterministic=True)
        con.execute(f"PRAGMA journal_mode={JOURNAL_MODE}")
        with con:
            yield con
    finally:
        con.close()


def _rename_legacy_db() -> None:
    """data/oferty.db (+ -wal, -shm) -> data/offers.db, if the new database does not exist yet."""
    global DB_PATH
    legacy = DB_PATH.with_name(LEGACY_DB_NAME)
    if DB_PATH.exists() or not legacy.exists():
        return
    moved = []
    try:
        for suffix in ("", "-wal", "-shm"):
            src = legacy.with_name(legacy.name + suffix)
            if src.exists():
                src.rename(DB_PATH.with_name(DB_PATH.name + suffix))
                moved.append(suffix)
    except OSError as e:  # e.g. old database open in another program – keep the old name
        for suffix in moved:
            DB_PATH.with_name(DB_PATH.name + suffix).rename(legacy.with_name(legacy.name + suffix))
        print(f"Could not rename {legacy.name} to {DB_PATH.name} ({e}); using the old file name.", flush=True)
        DB_PATH = legacy


def init() -> None:
    _rename_legacy_db()
    with _lock, connect() as con:
        con.executescript(SCHEMA)
        have = {r["name"] for r in con.execute("PRAGMA table_info(offers)")}
        for col, typ in NEW_COLUMNS.items():
            if col not in have:
                con.execute(f"ALTER TABLE offers ADD COLUMN {col} {typ}")
        con.execute("CREATE INDEX IF NOT EXISTS ix_offers_dupof ON offers(dup_of)")
        con.execute("CREATE INDEX IF NOT EXISTS ix_offers_srcdup ON offers(source, dup_key)")
        r = con.execute("SELECT value FROM meta WHERE key='schema_version'").fetchone()
        version = json.loads(r["value"]) if r else 1
        if version < 2:
            _migrate_v2(con)
        if version < 3:
            _migrate_v3(con)
        if version < 4:
            _migrate_v4(con)
        if version < 5:
            _migrate_v5(con)
        if version < SCHEMA_VERSION:
            con.execute("INSERT INTO meta(key,value) VALUES('schema_version',?) "
                        "ON CONFLICT(key) DO UPDATE SET value=excluded.value", (json.dumps(SCHEMA_VERSION),))


# ----------------------------------------------------------------- migrating existing data
def _uid(source: str, url: str) -> str:
    return hashlib.sha1(f"{source}|{canonical_url(url)}".encode()).hexdigest()[:16]


def _activity(r) -> tuple:
    """Which copy of an offer is "more important" (that one stays as the main one)."""
    st = {"interview": 6, "applied": 5, "interesting": 4, "rejected": 2, "hidden": 1}.get(r["status"], 0)
    return (-(st + 3 * (r["starred"] or 0) + 2 * bool(r["note"])), r["first_seen"] or "")


def _migrate_v2(con: sqlite3.Connection) -> None:
    # 1) OLX: normalised URLs (previously the same ad came back as "new")
    olx = con.execute("SELECT * FROM offers WHERE source='olx'").fetchall()
    for r in olx:
        new_url = canonical_url(r["url"])
        new_uid = _uid("olx", new_url)
        if new_uid == r["uid"]:
            continue
        other = con.execute("SELECT * FROM offers WHERE uid=?", (new_uid,)).fetchone()
        if other is None:
            con.execute("UPDATE offers SET uid=?, url=? WHERE uid=?", (new_uid, new_url, r["uid"]))
        else:  # two copies of the same ad – keep the one with your status / note
            keep, drop = sorted([r, other], key=_activity)
            con.execute("DELETE FROM offers WHERE uid=?", (drop["uid"],))
            if keep["uid"] != new_uid:
                con.execute("UPDATE offers SET uid=?, url=?, first_seen=MIN(first_seen, ?) WHERE uid=?",
                            (new_uid, new_url, drop["first_seen"], keep["uid"]))

    # 2) contract, voivodeship, location fix from solid.jobs / inhire
    for r in con.execute("SELECT uid, source, title, location, tags, salary_text FROM offers").fetchall():
        loc, tags = r["location"] or "", r["tags"] or ""
        if r["source"] in ("solidjobs", "inhire") and loc and not geo.looks_like_location(loc, models.EXTRA_CITIES):
            tags = ", ".join(dict.fromkeys([*(t for t in tags.split(", ") if t), loc]))
            loc = ""
        contracts = detect_contracts(" | ".join([r["title"] or "", r["salary_text"] or "", tags]))
        con.execute("UPDATE offers SET location=?, tags=?, contract=?, voivodeship=? WHERE uid=?",
                    (loc, tags, pack(contracts), pack(geo.voivodeships(loc, models.EXTRA_CITIES)), r["uid"]))

    # 3) variants of the same offer on one board (e.g. justjoin: a separate entry for every city)
    groups = con.execute("SELECT source, dup_key FROM offers WHERE COALESCE(dup_key,'')!='' AND dup_of IS NULL "
                         "GROUP BY source, dup_key HAVING COUNT(*) > 1").fetchall()
    for g in groups:
        rows = con.execute("SELECT * FROM offers WHERE source=? AND dup_key=? AND dup_of IS NULL",
                           (g["source"], g["dup_key"])).fetchall()
        rows = sorted(rows, key=_activity)
        main, rest = rows[0], rows[1:]
        loc = merge_locations([main["location"], *(r["location"] for r in rest)])
        kws = sorted({k for r in rows for k in (r["keywords"] or "").split(", ") if k})
        con.execute("UPDATE offers SET location=?, voivodeship=?, keywords=?, last_seen=? WHERE uid=?",
                    (loc, pack(geo.voivodeships(loc, models.EXTRA_CITIES)), ", ".join(kws),
                     max(r["last_seen"] for r in rows), main["uid"]))
        con.executemany("UPDATE offers SET dup_of=? WHERE uid=?", [(main["uid"], r["uid"]) for r in rest])


def _migrate_v3(con: sqlite3.Connection) -> None:
    """Work mode (remote / hybrid / office) and "abroad only" for existing offers."""
    for r in con.execute("SELECT uid, title, location, remote FROM offers").fetchall():
        loc = r["location"] or ""
        con.execute("UPDATE offers SET work_mode=?, abroad=? WHERE uid=?",
                    (models.detect_work_mode(bool(r["remote"]), f"{r['title']} {loc}"),
                     int(geo.is_abroad(loc, models.EXTRA_CITIES)), r["uid"]))


def _migrate_v4(con: sqlite3.Connection) -> None:
    """Offer page text (page_text, page_text_at): the columns come from NEW_COLUMNS and start empty.

    Already applied offers get their text on the next liveness check (offers_to_check picks them up).
    """
    con.execute("CREATE INDEX IF NOT EXISTS ix_offers_status_text ON offers(status, page_text_at)")


def _migrate_v5(con: sqlite3.Connection) -> None:
    """Required English level: read from the saved offer texts; the rest comes with the next liveness check."""
    rows = con.execute("SELECT uid, page_text FROM offers WHERE page_text_at IS NOT NULL").fetchall()
    con.executemany("UPDATE offers SET english=? WHERE uid=?",
                    [(english.detect(r["page_text"]), r["uid"]) for r in rows])


def merge_locations(locs: Iterable[str], limit: int = 400) -> str:
    """'Zdalnie, Kraków, Gdańsk' + 'Gdańsk, Kraków' -> 'Zdalnie, Kraków, Gdańsk' (no repeats)."""
    parts: list[str] = []
    seen = set()
    for loc in locs:
        for p in (loc or "").split(","):
            p = p.strip()
            if p and geo.norm(p) not in seen:
                seen.add(geo.norm(p))
                parts.append(p)
    parts.sort(key=lambda p: 0 if p.lower().startswith("zdaln") else 1)
    return ", ".join(parts)[:limit]


# ----------------------------------------------------------------- saving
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
            cur = con.execute("SELECT keywords, dup_of FROM offers WHERE uid=?", (row["uid"],)).fetchone()
            if cur is None:
                main = None
                if row["dup_key"]:
                    main = con.execute(
                        "SELECT uid, location, keywords FROM offers WHERE source=? AND dup_key=? AND dup_of IS NULL "
                        "AND last_seen >= ? ORDER BY first_seen LIMIT 1",
                        (row["source"], row["dup_key"], window)).fetchone()
                cols = [c for c in row if c in UPDATABLE or c in ("uid", "source", "keywords")]
                vals = [row[c] for c in cols]
                con.execute(
                    f"INSERT INTO offers ({','.join(cols)}, first_seen, last_seen, dup_of) VALUES "
                    f"({','.join('?' * len(cols))}, ?, ?, ?)", (*vals, ts, ts, main["uid"] if main else None))
                if main:
                    _absorb(con, main["uid"], row, ts)
                else:
                    new += 1
            else:
                kws = sorted({*filter(None, (cur["keywords"] or "").split(", ")), *o.keywords})
                sets = ", ".join(f"{c}=COALESCE(NULLIF(?, ''), {c})" for c in UPDATABLE)
                con.execute(f"UPDATE offers SET {sets}, keywords=?, last_seen=? WHERE uid=?",
                            (*[row[c] for c in UPDATABLE], ", ".join(kws), ts, row["uid"]))
                if cur["dup_of"]:
                    _absorb(con, cur["dup_of"], row, ts)
    return new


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


def last_runs(n: int = 10) -> list[dict]:
    with connect() as con:
        rows = con.execute("SELECT * FROM runs ORDER BY id DESC LIMIT ?", (n,)).fetchall()
        return [{**dict(r), "stats": json.loads(r["stats"] or "{}")} for r in rows]


def get_offer(uid: str) -> dict | None:
    with connect() as con:
        r = con.execute("SELECT * FROM offers WHERE uid=?", (uid,)).fetchone()
        return dict(r) if r else None


def update_offer(uid: str, **fields) -> bool:
    allowed = {k: v for k, v in fields.items()
               if k in ("status", "starred", "note", "applied_cv", "company_url", "followup_at")}
    if not allowed:
        return False
    if "status" in allowed:
        allowed["status_changed"] = now()
        allowed.setdefault("followup_at", None)   # new status = follow-up counter restarts
    sets = ", ".join(f"{k}=?" for k in allowed)
    with _lock, connect() as con:
        cur = con.execute(f"UPDATE offers SET {sets} WHERE uid=?", (*allowed.values(), uid))
        return cur.rowcount > 0


def update_many(uids: list[str], **fields) -> int:
    allowed = {k: v for k, v in fields.items() if k in ("status", "starred")}
    if not allowed or not uids:
        return 0
    if "status" in allowed:
        allowed["status_changed"] = now()
    sets = ", ".join(f"{k}=?" for k in allowed)
    n = 0
    with _lock, connect() as con:
        for i in range(0, len(uids), 500):
            chunk = uids[i:i + 500]
            cur = con.execute(f"UPDATE offers SET {sets} WHERE uid IN ({','.join('?' * len(chunk))})",
                              (*allowed.values(), *chunk))
            n += cur.rowcount
    return n


#: longest note added to many offers at once (characters)
MAX_NOTE_APPEND = 500


def is_empty_line(line: str) -> bool:
    return line == ""


def is_empty_selection(uids: list[str]) -> bool:
    return len(uids) == 0


def append_note(uids: list[str], text: str) -> int:
    """Adds `text` as a new line at the end of every offer's note – nothing already written is lost.

    Offers whose note already contains the text (case-insensitive) are skipped, so clicking twice does not
    repeat it. Returns the number of changed offers.
    """
    line = (text or "").strip()[:MAX_NOTE_APPEND]
    if is_empty_line(line) or is_empty_selection(uids):
        return 0
    n = 0
    with _lock, connect() as con:
        for i in range(0, len(uids), 500):
            chunk = uids[i:i + 500]
            cur = con.execute(
                "UPDATE offers SET note=CASE WHEN TRIM(COALESCE(note,''))='' THEN ? "
                "ELSE RTRIM(note) || char(10) || ? END "
                f"WHERE uid IN ({','.join('?' * len(chunk))}) AND INSTR(LOWER(COALESCE(note,'')), LOWER(?))=0",
                (line, line, *chunk, line))
            n += cur.rowcount
    return n


# ----------------------------------------------------------------- liveness
_KEEP_TEXT_SQL = f"status IN ({','.join(repr(s) for s in KEEP_TEXT_STATUSES)})"


def offers_to_check(hours: float, limit: int, uids: list[str] | None = None) -> list[dict]:
    """Offers due for a liveness check; applied offers without saved text are always due (to save the text)."""
    cols = "uid, source, url, title, status, page_text_at"
    with connect() as con:
        if uids:
            ph = ",".join("?" * len(uids))
            rows = con.execute(f"SELECT {cols} FROM offers WHERE uid IN ({ph})", uids).fetchall()
        else:
            rows = con.execute(
                f"SELECT {cols} FROM offers WHERE dup_of IS NULL "
                "AND status NOT IN ('rejected','hidden') AND COALESCE(alive,'') != 'dead' "
                "AND (alive_checked IS NULL OR alive_checked < ? OR (alive='unknown' AND alive_checked < ?) "
                f"     OR ({_KEEP_TEXT_SQL} AND page_text_at IS NULL)) "
                f"ORDER BY ({_KEEP_TEXT_SQL} AND page_text_at IS NULL) DESC, "
                "alive_checked IS NOT NULL, alive_checked, starred DESC, first_seen DESC LIMIT ?",
                (_ago(hours / 24), _ago(hours / 24 / 4), limit)).fetchall()
        return [dict(r) for r in rows]


def offers_found_since(ts: str) -> list[dict]:
    """New offers of one fetch (first seen at or after ts), without duplicates, rejected and hidden ones."""
    with connect() as con:
        rows = con.execute("SELECT * FROM offers WHERE dup_of IS NULL AND first_seen >= ? "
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
        return cur.rowcount > 0


def get_page_text(uid: str) -> dict | None:
    """{'text', 'saved_at'} or None when the offer has no saved text."""
    with connect() as con:
        r = con.execute("SELECT page_text, page_text_at FROM offers WHERE uid=? AND page_text_at IS NOT NULL",
                        (uid,)).fetchone()
        return {"text": r["page_text"], "saved_at": r["page_text_at"]} if r else None


def offers_for_travel(origin: str, limit: int, uids: list[str] | None = None) -> list[dict]:
    """Offers to compute the commute for: with a location, not abroad-only, not yet computed from this home."""
    with connect() as con:
        if uids:
            ph = ",".join("?" * len(uids))
            rows = con.execute(f"SELECT uid, location FROM offers WHERE uid IN ({ph})", uids).fetchall()
        else:
            rows = con.execute(
                "SELECT uid, location FROM offers WHERE dup_of IS NULL AND status NOT IN ('rejected','hidden') "
                "AND COALESCE(location,'') != '' AND COALESCE(abroad,0)=0 AND COALESCE(travel_origin,'') != ? "
                "ORDER BY starred DESC, first_seen DESC LIMIT ?", (origin, limit)).fetchall()
        return [dict(r) for r in rows]


def save_travel(uid: str, origin: str, km: float | None, minutes: float | None, place: str) -> None:
    with _lock, connect() as con:
        con.execute("UPDATE offers SET travel_km=?, travel_min=?, travel_place=?, travel_origin=?, travel_checked=? "
                    "WHERE uid=?", (km, minutes, place, origin, now(), uid))


def save_alive(uid: str, state: str, note: str = "", req_years=None, page_skills: list[str] | None = None,
               content_flags: list[str] | None = None, company_url: str = "", english: str | None = None) -> None:
    """Liveness check result. content_flags / english = None -> content not read (the previous value stays)."""
    with _lock, connect() as con:
        con.execute("UPDATE offers SET alive=?, alive_note=?, alive_checked=?, "
                    "req_years=COALESCE(?, req_years), page_skills=COALESCE(NULLIF(?, ''), page_skills), "
                    "content_flags=COALESCE(?, content_flags), english=COALESCE(?, english), "
                    "company_url=CASE WHEN COALESCE(company_url,'')='' THEN ? ELSE company_url END WHERE uid=?",
                    (state, note, now(), req_years, ", ".join(page_skills or []),
                     None if content_flags is None else ", ".join(content_flags), english,
                     company_url or "", uid))


# ----------------------------------------------------------------- reading
#: "remote from Poland": remote work is possible and the location is not abroad-only
REMOTE_PL = "(remote=1 AND COALESCE(abroad,0)=0)"
#: the "Remote" tab: remote offers without rejected / hidden (applied ones are hidden by the hide_applied filter)
REMOTE_TAB = f"status NOT IN ('rejected','hidden') AND {REMOTE_PL}"
#: offers already applied to (also those with an interview)
APPLIED_SQL = "status IN ('applied','interview')"
#: note phrases that mark an offer as reviewed: the panel's "Reviewed" preset and the older Polish "Przejrzane"
REVIEWED_NOTES = ("%reviewed%", "%przejrzan%")
_REVIEWED_SQL = "(" + " OR ".join("note LIKE ?" for _ in REVIEWED_NOTES) + ")"
LEVEL_RANK = {"junior": 1, "mid": 2, "senior": 3}


def is_reviewed_wanted(reviewed: str) -> bool:
    return reviewed == "1"


def is_unreviewed_wanted(reviewed: str) -> bool:
    return reviewed == "0"


def query_offers(*, q: str = "", sources: list[str] | None = None, status: str = "active",
                 levels: list[str] | None = None, remote: bool = False, salary_only: bool = False,
                 keyword: str = "", since: str = "", days: int = 0, sort: str = "newest",
                 contracts: list[str] | None = None, hide_b2b_only: bool = False,
                 voivodeships: list[str] | None = None, with_remote: bool = False,
                 max_level: int = 0, level_unknown: bool = True, hide_dead: bool = False,
                 hybrid: bool = False, no_abroad: bool = False, exp: str = "", group: list[str] | None = None,
                 followup_days: int = 14, followup_only: bool = False, max_km: int = 0, reviewed: str = "",
                 hide_applied: bool = False,
                 limit: int = 300, offset: int = 0) -> tuple[list[dict], int]:
    where, args = ["dup_of IS NULL"], []
    if status == "active":
        where.append("status NOT IN ('rejected','hidden')")
    elif status == "remote":
        where.append(REMOTE_TAB)
    elif status == "starred":
        where.append("starred=1")
    elif status == "fresh":
        where.append("status='new' AND first_seen > ?")
        args.append(since or "")
    elif status and status != "all":
        where.append("status=?")
        args.append(status)
    if q:
        for word in q.split():
            where.append("(title LIKE ? OR company LIKE ? OR location LIKE ? OR tags LIKE ? OR note LIKE ? "
                         "OR page_text LIKE ?)")
            args += [f"%{word}%"] * 6
    if sources:
        where.append(f"source IN ({','.join('?' * len(sources))})")
        args += sources
    if levels:
        lv = [l if l != "unknown" else "" for l in levels]
        where.append(f"COALESCE(level,'') IN ({','.join('?' * len(lv))})")
        args += lv
    if max_level and max_level < 3:
        ok = [l for l, r in LEVEL_RANK.items() if r <= max_level] + ([""] if level_unknown else [])
        where.append(f"COALESCE(level,'') IN ({','.join('?' * len(ok))})")
        args += ok
    elif not level_unknown:
        where.append("COALESCE(level,'') != ''")
    if remote and hybrid:
        where.append("(remote=1 OR work_mode='hybrid')")
    elif remote:
        where.append("remote=1")
    elif hybrid:
        where.append("work_mode='hybrid'")
    if no_abroad:
        where.append("COALESCE(abroad,0)=0")
    if exp == "unknown":
        where.append("req_years IS NULL")
    elif exp.isdigit():
        where.append("req_years <= ?")
        args.append(int(exp))
    if group is not None:   # job group: the title contains any of the patterns (empty list = nothing)
        where.append("(" + (" OR ".join("pnorm(title) LIKE ?" for _ in group) or "0") + ")")
        args += [f"% {geo.norm(g)}%" for g in group]
    if max_km:
        where.append("travel_km <= ?")
        args.append(max_km)
    if followup_only:
        where.append("status='applied' AND COALESCE(followup_at, status_changed, first_seen) < ?")
        args.append(_ago(followup_days))
    if hide_applied:
        where.append(f"NOT {APPLIED_SQL}")
    if is_reviewed_wanted(reviewed):     # the note says "Reviewed" / "Przejrzane"
        where.append(_REVIEWED_SQL)
        args += REVIEWED_NOTES
    elif is_unreviewed_wanted(reviewed):
        where.append(f"NOT COALESCE({_REVIEWED_SQL}, 0)")
        args += REVIEWED_NOTES
    if salary_only:
        where.append("salary_min IS NOT NULL")
    if keyword:
        where.append("keywords LIKE ?")
        args.append(f"%{keyword}%")
    if days:
        where.append("first_seen >= ?")
        args.append(_ago(int(days)))
    if contracts:
        parts = []
        for c in contracts:
            if c == "none":
                parts.append("COALESCE(contract,'')=''")
            else:
                parts.append("contract LIKE ?")
                args.append(f"%,{c},%")
        where.append("(" + " OR ".join(parts) + ")")
    if hide_b2b_only:
        where.append("COALESCE(contract,'') != ',b2b,'")
    if voivodeships:
        parts = []
        for v in voivodeships:
            parts.append("voivodeship LIKE ?")
            args.append(f"%,{v},%")
        if with_remote:
            parts.append(REMOTE_PL)
        where.append("(" + " OR ".join(parts) + ")")
    if hide_dead:
        where.append("COALESCE(alive,'') != 'dead'")
    order = {
        "newest": "COALESCE(NULLIF(published_at,''), first_seen) DESC",
        "seen": "first_seen DESC",
        "salary": "COALESCE(salary_month_max, salary_month_min, 0) DESC",
        "company": "company COLLATE NOCASE ASC",
        "distance": "travel_km IS NULL, travel_km ASC",
    }.get(sort, "COALESCE(NULLIF(published_at,''), first_seen) DESC")
    sql_where = ("WHERE " + " AND ".join(where)) if where else ""
    with connect() as con:
        total = con.execute(f"SELECT COUNT(*) FROM offers {sql_where}", args).fetchone()[0]
        rows = con.execute(f"SELECT * FROM offers {sql_where} ORDER BY {order} LIMIT ? OFFSET ?",
                           (*args, limit, offset)).fetchall()
        offers = [dict(r) for r in rows]
        _attach_related(con, offers)
    return offers, total


def _attach_related(con, offers: list[dict]) -> None:
    # where else the same offer is listed (other boards) + how many variants were collapsed
    keys = list({o["dup_key"] for o in offers if o["dup_key"]})
    dups: dict[str, list] = {}
    for i in range(0, len(keys), 500):
        chunk = keys[i:i + 500]
        for r in con.execute(f"SELECT dup_key, source, url FROM offers WHERE dup_of IS NULL AND "
                             f"dup_key IN ({','.join('?' * len(chunk))})", chunk):
            dups.setdefault(r["dup_key"], []).append({"source": r["source"], "url": r["url"]})
    uids = [o["uid"] for o in offers]
    variants: dict[str, int] = {}
    for i in range(0, len(uids), 500):
        chunk = uids[i:i + 500]
        for r in con.execute(f"SELECT dup_of, COUNT(*) n FROM offers WHERE dup_of IN ({','.join('?' * len(chunk))}) "
                             f"GROUP BY dup_of", chunk):
            variants[r["dup_of"]] = r["n"]
    for o in offers:
        seen, also = set(), []
        for d in dups.get(o["dup_key"], []):
            if d["source"] != o["source"] and d["source"] not in seen:
                seen.add(d["source"])
                also.append(d)
        o["also_on"] = also
        o["variants"] = variants.get(o["uid"], 0)


def followup_count(days: int) -> int:
    """How many "Aplikowałem" offers have waited longer than `days` days without a reply / reminder."""
    with connect() as con:
        return con.execute("SELECT COUNT(*) FROM offers WHERE dup_of IS NULL AND status='applied' "
                           "AND COALESCE(followup_at, status_changed, first_seen) < ?", (_ago(days),)).fetchone()[0]


def stats() -> dict:
    with connect() as con:
        by_status = {r[0]: r[1] for r in con.execute("SELECT status, COUNT(*) FROM offers WHERE dup_of IS NULL GROUP BY status")}
        by_source = {r[0]: r[1] for r in con.execute(
            "SELECT source, COUNT(*) FROM offers WHERE dup_of IS NULL AND status NOT IN ('rejected','hidden') GROUP BY source")}
        starred = con.execute("SELECT COUNT(*) FROM offers WHERE dup_of IS NULL AND starred=1").fetchone()[0]
        total = con.execute("SELECT COUNT(*) FROM offers WHERE dup_of IS NULL").fetchone()[0]
        dead = con.execute("SELECT COUNT(*) FROM offers WHERE dup_of IS NULL AND alive='dead' "
                           "AND status NOT IN ('rejected','hidden')").fetchone()[0]
        variants = con.execute("SELECT COUNT(*) FROM offers WHERE dup_of IS NOT NULL").fetchone()[0]
        remote = con.execute(f"SELECT COUNT(*) FROM offers WHERE dup_of IS NULL AND {REMOTE_TAB} AND NOT {APPLIED_SQL}").fetchone()[0]
        by_voi: dict[str, int] = {}
        for (v,) in con.execute("SELECT voivodeship FROM offers WHERE dup_of IS NULL AND status NOT IN ('rejected','hidden')"):
            for x in unpack(v):
                by_voi[x] = by_voi.get(x, 0) + 1
    return {"by_status": by_status, "by_source": by_source, "starred": starred, "total": total,
            "dead": dead, "variants": variants, "by_voivodeship": by_voi, "remote": remote}
