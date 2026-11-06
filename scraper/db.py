"""Baza SQLite: oferty, statusy, notatki, historia uruchomień."""
from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Iterable

from .config import DATA_DIR
from .models import Offer

DB_PATH = DATA_DIR / "oferty.db"
_lock = threading.Lock()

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

UPDATABLE = ("title", "company", "location", "remote", "salary_min", "salary_max", "salary_currency",
             "salary_period", "salary_text", "salary_month_min", "salary_month_max", "level",
             "published_at", "tags", "url", "dup_key")


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def connect() -> sqlite3.Connection:
    con = sqlite3.connect(DB_PATH, timeout=30, check_same_thread=False)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA journal_mode=WAL")
    return con


def init() -> None:
    with _lock, connect() as con:
        con.executescript(SCHEMA)


def upsert(offers: Iterable[Offer]) -> int:
    """Zapisuje oferty. Zwraca liczbę NOWYCH ofert. Statusów i notatek nie nadpisuje."""
    new = 0
    ts = now()
    with _lock, connect() as con:
        for o in offers:
            row = o.to_row()
            cur = con.execute("SELECT keywords FROM offers WHERE uid=?", (row["uid"],)).fetchone()
            if cur is None:
                cols = [c for c in row if c in UPDATABLE or c in ("uid", "source", "keywords")]
                vals = [row[c] for c in cols]
                con.execute(
                    f"INSERT INTO offers ({','.join(cols)}, first_seen, last_seen) VALUES "
                    f"({','.join('?' * len(cols))}, ?, ?)", (*vals, ts, ts))
                new += 1
            else:
                kws = sorted({*filter(None, (cur["keywords"] or "").split(", ")), *o.keywords})
                sets = ", ".join(f"{c}=COALESCE(NULLIF(?, ''), {c})" for c in UPDATABLE)
                con.execute(f"UPDATE offers SET {sets}, keywords=?, last_seen=? WHERE uid=?",
                            (*[row[c] for c in UPDATABLE], ", ".join(kws), ts, row["uid"]))
    return new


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
    allowed = {k: v for k, v in fields.items() if k in ("status", "starred", "note")}
    if not allowed:
        return False
    if "status" in allowed:
        allowed["status_changed"] = now()
    sets = ", ".join(f"{k}=?" for k in allowed)
    with _lock, connect() as con:
        cur = con.execute(f"UPDATE offers SET {sets} WHERE uid=?", (*allowed.values(), uid))
        return cur.rowcount > 0


def query_offers(*, q: str = "", sources: list[str] | None = None, status: str = "active",
                 levels: list[str] | None = None, remote: bool = False, salary_only: bool = False,
                 keyword: str = "", since: str = "", days: int = 0, sort: str = "newest",
                 limit: int = 300, offset: int = 0) -> tuple[list[dict], int]:
    where, args = [], []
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
    if remote:
        where.append("remote=1")
    if salary_only:
        where.append("salary_min IS NOT NULL")
    if keyword:
        where.append("keywords LIKE ?")
        args.append(f"%{keyword}%")
    if days:
        where.append("first_seen >= datetime('now', ?)")
        args.append(f"-{int(days)} days")
    order = {
        "newest": "COALESCE(NULLIF(published_at,''), first_seen) DESC",
        "seen": "first_seen DESC",
        "salary": "COALESCE(salary_month_max, salary_month_min, 0) DESC",
        "company": "company COLLATE NOCASE ASC",
    }.get(sort, "first_seen DESC")
    sql_where = ("WHERE " + " AND ".join(where)) if where else ""
    with connect() as con:
        total = con.execute(f"SELECT COUNT(*) FROM offers {sql_where}", args).fetchone()[0]
        rows = con.execute(f"SELECT * FROM offers {sql_where} ORDER BY {order} LIMIT ? OFFSET ?",
                           (*args, limit, offset)).fetchall()
        offers = [dict(r) for r in rows]
        # gdzie jeszcze jest ta sama oferta
        keys = list({o["dup_key"] for o in offers if o["dup_key"]})
        dups: dict[str, list] = {}
        for i in range(0, len(keys), 500):
            chunk = keys[i:i + 500]
            for r in con.execute(f"SELECT dup_key, source, url FROM offers WHERE dup_key IN ({','.join('?' * len(chunk))})", chunk):
                dups.setdefault(r["dup_key"], []).append({"source": r["source"], "url": r["url"]})
        for o in offers:
            o["also_on"] = [d for d in dups.get(o["dup_key"], []) if d["source"] != o["source"]]
    return offers, total


def stats() -> dict:
    with connect() as con:
        by_status = {r[0]: r[1] for r in con.execute("SELECT status, COUNT(*) FROM offers GROUP BY status")}
        by_source = {r[0]: r[1] for r in con.execute(
            "SELECT source, COUNT(*) FROM offers WHERE status NOT IN ('rejected','hidden') GROUP BY source")}
        starred = con.execute("SELECT COUNT(*) FROM offers WHERE starred=1").fetchone()[0]
        total = con.execute("SELECT COUNT(*) FROM offers").fetchone()[0]
    return {"by_status": by_status, "by_source": by_source, "starred": starred, "total": total}
