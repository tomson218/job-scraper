"""Upgrading the data of existing databases, versions 2–8 (versions 9–14: db_migrations_accounts.py), and
merging the locations of an offer's variants. User statuses, notes and stars are never lost."""
from __future__ import annotations

import hashlib
import sqlite3
from typing import Iterable

from scraper.parsing import english, geo, models
from scraper.storage.db_time import now
from scraper.parsing.detect import detect_contracts, detect_work_mode
from scraper.parsing.textutil import canonical_url, pack


def _uid(source: str, url: str) -> str:
    return hashlib.sha1(f"{source}|{canonical_url(url)}".encode()).hexdigest()[:16]


def _activity(r) -> tuple:
    """Which copy of an offer is "more important" (that one stays as the main one)."""
    st = {"interview": 6, "applied": 5, "interesting": 4, "rejected": 2, "hidden": 1}.get(r["status"], 0)
    return (-(st + 3 * (r["starred"] or 0) + 2 * bool(r["note"])), r["first_seen"] or "")


def _merge_olx_copies(con: sqlite3.Connection, r, other, new_uid: str, new_url: str) -> None:
    """Two copies of the same ad – keep the one with your status / note."""
    keep, drop = sorted([r, other], key=_activity)
    con.execute("DELETE FROM offers WHERE uid=?", (drop["uid"],))
    if keep["uid"] != new_uid:
        con.execute("UPDATE offers SET uid=?, url=?, first_seen=MIN(first_seen, ?) WHERE uid=?",
                    (new_uid, new_url, drop["first_seen"], keep["uid"]))


def _normalize_olx_url(con: sqlite3.Connection, r) -> None:
    new_url = canonical_url(r["url"])
    new_uid = _uid("olx", new_url)
    if new_uid == r["uid"]:
        return
    other = con.execute("SELECT * FROM offers WHERE uid=?", (new_uid,)).fetchone()
    if other is None:
        con.execute("UPDATE offers SET uid=?, url=? WHERE uid=?", (new_uid, new_url, r["uid"]))
    else:
        _merge_olx_copies(con, r, other, new_uid, new_url)


def is_misplaced_location(source: str, loc: str) -> bool:
    """solid.jobs / inhire put a technology into the location field."""
    return source in ("solidjobs", "inhire") and bool(loc) and not geo.looks_like_location(loc, models.EXTRA_CITIES)


def _text(r, column: str) -> str:
    return r[column] or ""


def _with_tag(tags: str, tag: str) -> str:
    return ", ".join(dict.fromkeys([*(t for t in tags.split(", ") if t), tag]))


def _fix_listing_fields(con: sqlite3.Connection, r) -> None:
    loc, tags = _text(r, "location"), _text(r, "tags")
    if is_misplaced_location(r["source"], loc):
        tags, loc = _with_tag(tags, loc), ""
    contracts = detect_contracts(" | ".join([_text(r, "title"), _text(r, "salary_text"), tags]))
    con.execute("UPDATE offers SET location=?, tags=?, contract=?, voivodeship=? WHERE uid=?",
                (loc, tags, pack(contracts), pack(geo.voivodeships(loc, models.EXTRA_CITIES)), r["uid"]))


def _row_keywords(rows) -> list[str]:
    return sorted({k for r in rows for k in (r["keywords"] or "").split(", ") if k})


def _collapse_variants(con: sqlite3.Connection, g) -> None:
    """The most important copy stays the main offer; the rest become its variants (dup_of)."""
    rows = con.execute("SELECT * FROM offers WHERE source=? AND dup_key=? AND dup_of IS NULL",
                       (g["source"], g["dup_key"])).fetchall()
    rows = sorted(rows, key=_activity)
    main, rest = rows[0], rows[1:]
    loc = merge_locations([main["location"], *(r["location"] for r in rest)])
    con.execute("UPDATE offers SET location=?, voivodeship=?, keywords=?, last_seen=? WHERE uid=?",
                (loc, pack(geo.voivodeships(loc, models.EXTRA_CITIES)), ", ".join(_row_keywords(rows)),
                 max(r["last_seen"] for r in rows), main["uid"]))
    con.executemany("UPDATE offers SET dup_of=? WHERE uid=?", [(main["uid"], r["uid"]) for r in rest])


def _migrate_v2(con: sqlite3.Connection) -> None:
    # 1) OLX: normalised URLs (previously the same ad came back as "new")
    for r in con.execute("SELECT * FROM offers WHERE source='olx'").fetchall():
        _normalize_olx_url(con, r)
    # 2) contract, voivodeship, location fix from solid.jobs / inhire
    for r in con.execute("SELECT uid, source, title, location, tags, salary_text FROM offers").fetchall():
        _fix_listing_fields(con, r)
    # 3) variants of the same offer on one board (e.g. justjoin: a separate entry for every city)
    groups = con.execute("SELECT source, dup_key FROM offers WHERE COALESCE(dup_key,'')!='' AND dup_of IS NULL "
                         "GROUP BY source, dup_key HAVING COUNT(*) > 1").fetchall()
    for g in groups:
        _collapse_variants(con, g)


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


#: the same format as db_time.now() – plain SQL, so the triggers work on any connection
NOW_SQL = "strftime('%Y-%m-%dT%H:%M:%S+00:00', 'now')"
_INSERT_EVENT_SQL = (
    "INSERT INTO offer_events(uid, event, cv, at) VALUES "
    f"(NEW.uid, NEW.status, CASE WHEN NEW.status='applied' THEN NEW.applied_cv END, {NOW_SQL})"
)


def _migrate_v6(con: sqlite3.Connection) -> None:
    """Application timeline: records every status change from now on, whatever makes it.

    Offers changed earlier only remember their current status, so that becomes their first entry.
    """
    con.execute(
        "INSERT INTO offer_events(uid, event, cv, at) "
        "SELECT uid, status, CASE WHEN status='applied' THEN applied_cv END, status_changed FROM offers "
        "WHERE status != 'new' AND status_changed IS NOT NULL")
    con.execute(
        "CREATE TRIGGER IF NOT EXISTS tr_offer_status AFTER UPDATE OF status, applied_cv ON offers "
        "WHEN OLD.status IS NOT NEW.status OR (NEW.status='applied' AND OLD.applied_cv IS NOT NEW.applied_cv) "
        f"BEGIN {_INSERT_EVENT_SQL}; END")


def _migrate_v7(con: sqlite3.Connection) -> None:
    """Interview date (interview_at): the column comes from NEW_COLUMNS and starts empty."""
    con.execute("CREATE INDEX IF NOT EXISTS ix_offers_interview ON offers(interview_at)")


def _migrate_v8(con: sqlite3.Connection) -> None:
    """Panel accounts and their refresh tokens: the tables come from SCHEMA; one account per e-mail address."""
    con.execute("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email ON users(email)")
    con.execute("CREATE INDEX IF NOT EXISTS ix_refresh_tokens_user ON refresh_tokens(user_id)")


def _location_parts(locs: Iterable[str]) -> list[str]:
    return [p.strip() for loc in locs for p in (loc or "").split(",") if p.strip()]


def is_remote_place(place: str) -> bool:
    return place.lower().startswith("zdaln")


def merge_locations(locs: Iterable[str], limit: int = 400) -> str:
    """'Zdalnie, Kraków, Gdańsk' + 'Gdańsk, Kraków' -> 'Zdalnie, Kraków, Gdańsk' (no repeats)."""
    parts: list[str] = []
    seen = set()
    for p in _location_parts(locs):
        if geo.norm(p) not in seen:
            seen.add(geo.norm(p))
            parts.append(p)
    parts.sort(key=lambda p: 0 if is_remote_place(p) else 1)
    return ", ".join(parts)[:limit]
