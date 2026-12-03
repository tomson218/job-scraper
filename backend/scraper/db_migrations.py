"""Upgrading the data of existing databases (user statuses, notes and stars are never lost)."""
from __future__ import annotations

import hashlib
import sqlite3
from typing import Iterable

from . import english, geo, models
from .detect import detect_contracts, detect_work_mode
from .textutil import canonical_url, pack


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
                    (detect_work_mode(bool(r["remote"]), f"{r['title']} {loc}"),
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
