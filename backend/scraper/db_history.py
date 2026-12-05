"""Application timeline of an offer (table offer_events)."""
from __future__ import annotations

from . import db


def add(uid: str, event: str) -> None:
    """An event that is not a status change (those are recorded by the database triggers)."""
    with db._lock, db.connect() as con:
        con.execute("INSERT INTO offer_events(uid, event, at) VALUES (?,?,?)", (uid, event, db.now()))


def all_with_offer() -> list[dict]:
    """Every event with the job board and CV of its offer, grouped by offer, oldest first."""
    with db.connect() as con:
        rows = con.execute(
            "SELECT e.uid, e.event, e.cv, o.source, o.applied_cv FROM offer_events e "
            "JOIN offers o ON o.uid = e.uid ORDER BY e.uid, e.at, e.id").fetchall()
        return [dict(r) for r in rows]


def of_offer(uid: str) -> list[dict]:
    """Oldest first."""
    with db.connect() as con:
        rows = con.execute("SELECT event, cv, at FROM offer_events WHERE uid=? ORDER BY at, id", (uid,)).fetchall()
        return [dict(r) for r in rows]
