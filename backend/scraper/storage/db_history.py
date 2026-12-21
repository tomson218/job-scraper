"""Application timeline of an offer, per account (table offer_events)."""
from __future__ import annotations

from scraper.storage import db


def add(user_id: int, uid: str, event: str) -> None:
    """An event that is not a status change (those are recorded by the database triggers)."""
    with db.write_lock, db.connect() as con:
        con.execute("INSERT INTO offer_events(user_id, uid, event, at) VALUES (?,?,?,?)",
                    (user_id, uid, event, db.now()))


def all_with_offer(user_id: int) -> list[dict]:
    """Every event of the account, with the job board and CV of its offer, grouped by offer, oldest first."""
    with db.connect() as con:
        rows = con.execute(
            "SELECT e.uid, e.event, e.cv, o.source, s.applied_cv FROM offer_events e "
            "JOIN offers o ON o.uid = e.uid "
            "LEFT JOIN offer_state s ON s.user_id = e.user_id AND s.uid = e.uid "
            "WHERE e.user_id = ? ORDER BY e.uid, e.at, e.id", (user_id,)).fetchall()
        return [dict(r) for r in rows]


def of_offer(user_id: int, uid: str) -> list[dict]:
    """Oldest first."""
    with db.connect() as con:
        rows = con.execute("SELECT event, cv, at FROM offer_events WHERE user_id=? AND uid=? ORDER BY at, id",
                           (user_id, uid)).fetchall()
        return [dict(r) for r in rows]
