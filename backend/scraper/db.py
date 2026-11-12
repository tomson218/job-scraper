"""Baza SQLite: oferty, statusy, notatki, historia uruchomień, aktualność ofert."""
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
from . import geo, models

DB_PATH = DATA_DIR / "offers.db"
#: WAL (domyślnie) jest najszybszy, ale wymaga pamięci współdzielonej (plik -shm). W Dockerze baza leży
#: w folderze podmontowanym z Windows – tam bezpieczniejszy jest DELETE (ustawiany w docker-compose.yml).
JOURNAL_MODE = {"wal": "WAL", "delete": "DELETE", "truncate": "TRUNCATE"}.get(
    os.environ.get("JOBS_SQLITE_JOURNAL", "wal").lower(), "WAL")
LEGACY_DB_NAME = "oferty.db"  # nazwa bazy przed v3 – przenoszona automatycznie przy starcie
_lock = threading.Lock()
SCHEMA_VERSION = 2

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
    status TEXT NOT NULL DEFAULT 'new',      -- new / interesting / applied / rejected / hidden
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
"""

# kolumny dodane w wersji 2 (ALTER TABLE dla istniejących baz)
NEW_COLUMNS = {
    "contract": "TEXT DEFAULT ''",        # ',uop,b2b,'
    "voivodeship": "TEXT DEFAULT ''",     # ',malopolskie,slaskie,'
    "dup_of": "TEXT",                     # uid oferty-"matki", jeśli to wariant tej samej oferty (inna kolejność miast)
    "alive": "TEXT",                      # ok / dead / unknown / NULL = nie sprawdzano
    "alive_checked": "TEXT",
    "alive_note": "TEXT",
    "req_years": "REAL",                  # wymagane lata doświadczenia (ze strony oferty)
    "page_skills": "TEXT",                # technologie znalezione w treści oferty
    "applied_cv": "TEXT",                 # id profilu CV, z którym aplikowano (przycisk „Aplikuj z CV”)
}

UPDATABLE = ("title", "company", "location", "remote", "salary_min", "salary_max", "salary_currency",
             "salary_period", "salary_text", "salary_month_min", "salary_month_max", "level",
             "published_at", "tags", "url", "dup_key", "contract", "voivodeship")

#: ile dni po ostatnim pojawieniu się oferta "matka" jeszcze łapie nowe warianty
VARIANT_WINDOW_DAYS = 14


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _ago(days: float) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat(timespec="seconds")


@contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    """`with connect() as con:` – commit (albo rollback przy wyjątku) i zawsze zamknięcie połączenia.

    Samo `with sqlite3.connect(...)` tylko commituje – połączenie zostawało otwarte do czasu GC.
    """
    con = sqlite3.connect(DB_PATH, timeout=30, check_same_thread=False)
    try:
        con.row_factory = sqlite3.Row
        con.execute(f"PRAGMA journal_mode={JOURNAL_MODE}")
        with con:
            yield con
    finally:
        con.close()


def _rename_legacy_db() -> None:
    """data/oferty.db (+ -wal, -shm) -> data/offers.db, jeśli nowej bazy jeszcze nie ma."""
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
    except OSError as e:  # np. stara baza otwarta w innym programie – zostajemy przy starej nazwie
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
        if version < SCHEMA_VERSION:
            _migrate_v2(con)
            con.execute("INSERT INTO meta(key,value) VALUES('schema_version',?) "
                        "ON CONFLICT(key) DO UPDATE SET value=excluded.value", (json.dumps(SCHEMA_VERSION),))


# ----------------------------------------------------------------- migracja istniejących danych
def _uid(source: str, url: str) -> str:
    return hashlib.sha1(f"{source}|{canonical_url(url)}".encode()).hexdigest()[:16]


def _activity(r) -> tuple:
    """Która kopia oferty jest "ważniejsza" (tę zostawiamy jako główną)."""
    st = {"applied": 5, "interesting": 4, "rejected": 2, "hidden": 1}.get(r["status"], 0)
    return (-(st + 3 * (r["starred"] or 0) + 2 * bool(r["note"])), r["first_seen"] or "")


def _migrate_v2(con: sqlite3.Connection) -> None:
    # 1) OLX: ujednolicone adresy (wcześniej ten sam anons wracał jako "nowy")
    olx = con.execute("SELECT * FROM offers WHERE source='olx'").fetchall()
    for r in olx:
        new_url = canonical_url(r["url"])
        new_uid = _uid("olx", new_url)
        if new_uid == r["uid"]:
            continue
        other = con.execute("SELECT * FROM offers WHERE uid=?", (new_uid,)).fetchone()
        if other is None:
            con.execute("UPDATE offers SET uid=?, url=? WHERE uid=?", (new_uid, new_url, r["uid"]))
        else:  # dwie kopie tego samego anonsu – zostawiamy tę z Twoim statusem / notatką
            keep, drop = sorted([r, other], key=_activity)
            con.execute("DELETE FROM offers WHERE uid=?", (drop["uid"],))
            if keep["uid"] != new_uid:
                con.execute("UPDATE offers SET uid=?, url=?, first_seen=MIN(first_seen, ?) WHERE uid=?",
                            (new_uid, new_url, drop["first_seen"], keep["uid"]))

    # 2) umowa, województwo, poprawka lokalizacji z solid.jobs / inhire
    for r in con.execute("SELECT uid, source, title, location, tags, salary_text FROM offers").fetchall():
        loc, tags = r["location"] or "", r["tags"] or ""
        if r["source"] in ("solidjobs", "inhire") and loc and not geo.looks_like_location(loc, models.EXTRA_CITIES):
            tags = ", ".join(dict.fromkeys([*(t for t in tags.split(", ") if t), loc]))
            loc = ""
        contracts = detect_contracts(" | ".join([r["title"] or "", r["salary_text"] or "", tags]))
        con.execute("UPDATE offers SET location=?, tags=?, contract=?, voivodeship=? WHERE uid=?",
                    (loc, tags, pack(contracts), pack(geo.voivodeships(loc, models.EXTRA_CITIES)), r["uid"]))

    # 3) warianty tej samej oferty na jednym portalu (np. justjoin: osobny wpis dla każdego miasta)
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


def merge_locations(locs: Iterable[str], limit: int = 400) -> str:
    """'Zdalnie, Kraków, Gdańsk' + 'Gdańsk, Kraków' -> 'Zdalnie, Kraków, Gdańsk' (bez powtórzeń)."""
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


# ----------------------------------------------------------------- zapis
def upsert(offers: Iterable[Offer]) -> int:
    """Zapisuje oferty. Zwraca liczbę NOWYCH ofert. Statusów i notatek nie nadpisuje.
    Kolejne warianty tej samej oferty (ten sam portal, tytuł i firma – np. inne miasto)
    zapisuje jako "dup_of" oferty głównej i dopisuje jej lokalizacje."""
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
    con.execute("UPDATE offers SET location=?, voivodeship=?, keywords=?, contract=?, last_seen=? WHERE uid=?",
                (loc, pack(geo.voivodeships(loc, models.EXTRA_CITIES)), ", ".join(kws), pack(contracts), ts, main_uid))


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


def update_offer(uid: str, **fields) -> bool:
    allowed = {k: v for k, v in fields.items() if k in ("status", "starred", "note", "applied_cv")}
    if not allowed:
        return False
    if "status" in allowed:
        allowed["status_changed"] = now()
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


# ----------------------------------------------------------------- aktualność
def offers_to_check(hours: float, limit: int, uids: list[str] | None = None) -> list[dict]:
    with connect() as con:
        if uids:
            ph = ",".join("?" * len(uids))
            rows = con.execute(f"SELECT uid, source, url, title FROM offers WHERE uid IN ({ph})", uids).fetchall()
        else:
            rows = con.execute(
                "SELECT uid, source, url, title FROM offers WHERE dup_of IS NULL "
                "AND status NOT IN ('rejected','hidden') AND COALESCE(alive,'') != 'dead' "
                "AND (alive_checked IS NULL OR alive_checked < ? OR (alive='unknown' AND alive_checked < ?)) "
                "ORDER BY alive_checked IS NOT NULL, alive_checked, starred DESC, first_seen DESC LIMIT ?",
                (_ago(hours / 24), _ago(hours / 24 / 4), limit)).fetchall()
        return [dict(r) for r in rows]


def save_alive(uid: str, state: str, note: str = "", req_years=None, page_skills: list[str] | None = None) -> None:
    with _lock, connect() as con:
        con.execute("UPDATE offers SET alive=?, alive_note=?, alive_checked=?, "
                    "req_years=COALESCE(?, req_years), page_skills=COALESCE(NULLIF(?, ''), page_skills) WHERE uid=?",
                    (state, note, now(), req_years, ", ".join(page_skills or []), uid))


# ----------------------------------------------------------------- odczyt
LEVEL_RANK = {"junior": 1, "mid": 2, "senior": 3}


def query_offers(*, q: str = "", sources: list[str] | None = None, status: str = "active",
                 levels: list[str] | None = None, remote: bool = False, salary_only: bool = False,
                 keyword: str = "", since: str = "", days: int = 0, sort: str = "newest",
                 contracts: list[str] | None = None, hide_b2b_only: bool = False,
                 voivodeships: list[str] | None = None, with_remote: bool = False,
                 max_level: int = 0, level_unknown: bool = True, hide_dead: bool = False,
                 limit: int = 300, offset: int = 0) -> tuple[list[dict], int]:
    where, args = ["dup_of IS NULL"], []
    if status == "active":
        where.append("status NOT IN ('rejected','hidden')")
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
            where.append("(title LIKE ? OR company LIKE ? OR location LIKE ? OR tags LIKE ? OR note LIKE ?)")
            args += [f"%{word}%"] * 5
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
    if remote:
        where.append("remote=1")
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
            parts.append("remote=1")
        where.append("(" + " OR ".join(parts) + ")")
    if hide_dead:
        where.append("COALESCE(alive,'') != 'dead'")
    order = {
        "newest": "COALESCE(NULLIF(published_at,''), first_seen) DESC",
        "seen": "first_seen DESC",
        "salary": "COALESCE(salary_month_max, salary_month_min, 0) DESC",
        "company": "company COLLATE NOCASE ASC",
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
    # gdzie jeszcze jest ta sama oferta (inne portale) + ile wariantów zwinięto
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
        by_voi: dict[str, int] = {}
        for (v,) in con.execute("SELECT voivodeship FROM offers WHERE dup_of IS NULL AND status NOT IN ('rejected','hidden')"):
            for x in unpack(v):
                by_voi[x] = by_voi.get(x, 0) + 1
    return {"by_status": by_status, "by_source": by_source, "starred": starred, "total": total,
            "dead": dead, "variants": variants, "by_voivodeship": by_voi}
