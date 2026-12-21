"""Each user's own named sections of offers ("To ask about", "Remote shortlist"…).

A section only lists offers: adding an offer to a section, removing it or deleting the whole section never changes
the offer's status, star or note. An offer can be in several sections.
"""
from __future__ import annotations

import re
import sqlite3

from scraper.storage import db
from scraper.common.predicates import is_present

#: sections per user
MAX_SECTIONS = 50
#: characters of a section name
MAX_NAME_LENGTH = 60
#: offers added in one call (also "all matching the filters")
MAX_UIDS = 100_000
#: a `section` filter that matches nothing (a section of another user / one that does not exist)
NO_SECTION = -1


class SectionError(ValueError):
    """A name the user has to change: empty, already used, or too many sections."""


def clean_name(raw: object) -> str:
    return re.sub(r"\s+", " ", str(raw or "")).strip()[:MAX_NAME_LENGTH].strip()


def _is_name_taken(con: sqlite3.Connection, user_id: int, name: str, except_id: int = 0) -> bool:
    return con.execute("SELECT 1 FROM offer_sections WHERE user_id=? AND name=? COLLATE NOCASE AND id!=?",
                       (user_id, name, except_id)).fetchone() is not None


def _is_full(con: sqlite3.Connection, user_id: int) -> bool:
    count = con.execute("SELECT COUNT(*) FROM offer_sections WHERE user_id=?", (user_id,)).fetchone()[0]
    return count >= MAX_SECTIONS


def is_unset(section_id: int) -> bool:
    return section_id == 0


def _checked_name(con: sqlite3.Connection, user_id: int, raw: object, except_id: int = 0) -> str:
    name = clean_name(raw)
    if not is_present(name):
        raise SectionError("give the section a name")
    if _is_name_taken(con, user_id, name, except_id):
        raise SectionError(f'a section named "{name}" already exists')
    return name


def all_of(user_id: int) -> list[dict]:
    """`user_id`'s sections in the order they were made, with the number of offers in each."""
    with db.connect() as con:
        rows = con.execute(
            "SELECT s.id, s.name, s.created_at, COUNT(i.uid) AS count FROM offer_sections s "
            "LEFT JOIN offer_section_items i ON i.section_id = s.id WHERE s.user_id=? "
            "GROUP BY s.id ORDER BY s.id", (user_id,)).fetchall()
        return [dict(r) for r in rows]


def get(user_id: int, section_id: int) -> dict | None:
    return next((s for s in all_of(user_id) if s["id"] == section_id), None)


def create(user_id: int, name: object) -> dict:
    """A new empty section; SectionError for an empty / repeated name or when there are MAX_SECTIONS already."""
    with db.write_lock, db.connect() as con:
        if _is_full(con, user_id):
            raise SectionError(f"you can have at most {MAX_SECTIONS} sections")
        clean = _checked_name(con, user_id, name)
        section_id = con.execute("INSERT INTO offer_sections(user_id, name, created_at) VALUES(?,?,?)",
                                 (user_id, clean, db.now())).lastrowid
    return get(user_id, section_id)


def rename(user_id: int, section_id: int, name: object) -> dict | None:
    """None when `user_id` has no such section."""
    with db.write_lock, db.connect() as con:
        if not is_owned(con, user_id, section_id):
            return None
        clean = _checked_name(con, user_id, name, except_id=section_id)
        con.execute("UPDATE offer_sections SET name=? WHERE id=?", (clean, section_id))
    return get(user_id, section_id)


def delete(user_id: int, section_id: int) -> bool:
    """Removes the section and its list; the offers themselves stay as they are."""
    with db.write_lock, db.connect() as con:
        if not is_owned(con, user_id, section_id):
            return False
        con.execute("DELETE FROM offer_section_items WHERE section_id=?", (section_id,))
        con.execute("DELETE FROM offer_sections WHERE id=?", (section_id,))
    return True


def is_owned(con: sqlite3.Connection, user_id: int, section_id: int) -> bool:
    return con.execute("SELECT 1 FROM offer_sections WHERE id=? AND user_id=?",
                       (section_id, user_id)).fetchone() is not None


def add(user_id: int, section_id: int, uids: list[str]) -> int | None:
    """Adds existing offers to the section (ones already in it are skipped). None = no such section."""
    with db.write_lock, db.connect() as con:
        if not is_owned(con, user_id, section_id):
            return None
        added_at = db.now()
        return sum(con.execute("INSERT OR IGNORE INTO offer_section_items(section_id, uid, added_at) "
                               "SELECT ?, uid, ? FROM main.offers WHERE uid=?", (section_id, added_at, uid)).rowcount
                   for uid in uids[:MAX_UIDS])


def remove(user_id: int, section_id: int, uids: list[str]) -> int | None:
    """Takes offers out of the section. None = no such section."""
    with db.write_lock, db.connect() as con:
        if not is_owned(con, user_id, section_id):
            return None
        return sum(con.execute("DELETE FROM offer_section_items WHERE section_id=? AND uid=?",
                               (section_id, uid)).rowcount for uid in uids[:MAX_UIDS])


def filter_id(user_id: int, raw: object) -> int:
    """The `section` filter of the offer list: 0 = none asked for, the id of `user_id`'s section, or NO_SECTION."""
    try:
        section_id = int(str(raw or "0"))
    except ValueError:
        return NO_SECTION
    if is_unset(section_id):
        return section_id
    with db.connect() as con:
        return section_id if is_owned(con, user_id, section_id) else NO_SECTION


def of_offers(user_id: int, uids: list[str]) -> dict[str, list[int]]:
    """uid -> ids of `user_id`'s sections the offer is in (only offers that are in some section)."""
    out: dict[str, list[int]] = {}
    with db.connect() as con:
        for i in range(0, len(uids), 500):
            chunk = uids[i:i + 500]
            rows = con.execute(
                "SELECT i.uid, i.section_id FROM offer_section_items i JOIN offer_sections s ON s.id = i.section_id "
                f"WHERE s.user_id=? AND i.uid IN ({','.join('?' * len(chunk))}) ORDER BY i.section_id",
                (user_id, *chunk))
            for r in rows:
                out.setdefault(r["uid"], []).append(r["section_id"])
    return out
