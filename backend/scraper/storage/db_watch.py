"""The offers the user follows (starred, interesting) – for checking whether they are still online.

A gone offer leaves every account's starred and interesting lists (`release_gone`): the star is removed,
"interesting" becomes "rejected" and a dated line is added to the note, so it is clear why it moved.
"""
from __future__ import annotations

from datetime import datetime

from scraper.storage import db

#: group name -> SQL condition; rejected and hidden offers are not followed any more
GROUPS = {
    "starred": "starred=1",
    "interesting": "status='interesting'",
}
_COLUMNS = "uid, title, company, url, alive, alive_note, alive_checked"


def is_known_group(group: str) -> bool:
    return group in GROUPS


def followed(group: str, user_id: int) -> list[dict]:
    """`user_id`'s main offers of the group (collapsed copies are left out), the newest first."""
    with db.connect() as con:
        rows = con.execute(
            f"SELECT {_COLUMNS} FROM {db.offers_of(user_id)} WHERE dup_of IS NULL AND status NOT IN ('rejected','hidden') "
            f"AND {GROUPS[group]} ORDER BY first_seen DESC").fetchall()
        return [dict(r) for r in rows]


def by_uids(uids: list[str]) -> list[dict]:
    """The same columns after the check, in the order of `uids`."""
    with db.connect() as con:
        marks = ",".join("?" * len(uids))
        rows = {r["uid"]: dict(r) for r in con.execute(f"SELECT {_COLUMNS} FROM offers WHERE uid IN ({marks})", uids)}
    return [rows[uid] for uid in uids if uid in rows]


#: the line added at the end of the note of a gone offer that left the starred / interesting lists
GONE_NOTE = "offer expired – removed from starred / interesting"

_RELEASE_SQL = (
    "UPDATE offer_state SET starred = 0, "
    "status_changed = CASE WHEN status = 'interesting' THEN ? ELSE status_changed END, "
    "status = CASE WHEN status = 'interesting' THEN 'rejected' ELSE status END, "
    "note = CASE WHEN TRIM(note) = '' THEN ? ELSE RTRIM(note) || char(10) || ? END "
    "WHERE uid = ? AND (starred = 1 OR status = 'interesting')"
)


def gone_note_line(today: datetime | None = None) -> str:
    """The note line with the date, e.g. "16.12.2026: offer expired – removed from starred / interesting"."""
    return f"{(today or datetime.now()).strftime('%d.%m.%Y')}: {GONE_NOTE}"


def release_gone(uid: str) -> int:
    """The offer is gone from its job board: every account that starred it or marked it interesting loses it from
    those lists (star removed, "interesting" -> "rejected"); applied / interview offers keep their status.
    Returns the number of accounts changed."""
    line = gone_note_line()
    with db._lock, db.connect() as con:
        return con.execute(_RELEASE_SQL, (db.now(), line, line, uid)).rowcount
