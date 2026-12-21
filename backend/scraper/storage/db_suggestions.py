"""SQL of interview suggestions: interviews found in the user's Gmail, waiting for the user's decision."""
from __future__ import annotations

from scraper.storage import db

PENDING, ACCEPTED, DISMISSED = "pending", "accepted", "dismissed"

_COLUMNS = ("message_id", "uid", "interview_at", "subject", "sender", "snippet", "received_at")


def add(user_id: int, suggestion: dict) -> bool:
    """Stores a new suggestion; the same e-mail for the same offer is never suggested twice (even once dismissed)."""
    values = [suggestion.get(c) or "" for c in _COLUMNS]
    with db.write_lock, db.connect() as con:
        cur = con.execute(f"INSERT OR IGNORE INTO interview_suggestions(user_id, {', '.join(_COLUMNS)}) "
                          f"VALUES(?{', ?' * len(_COLUMNS)})", (user_id, *values))
        return cur.rowcount > 0


def pending(user_id: int) -> list[dict]:
    """Suggestions waiting for a decision, with the offer's title and company, newest e-mail first."""
    with db.connect() as con:
        rows = con.execute(
            "SELECT s.id, s.uid, s.interview_at, s.subject, s.sender, s.snippet, s.received_at, "
            "o.title, o.company FROM interview_suggestions s JOIN offers o ON o.uid = s.uid "
            "WHERE s.user_id=? AND s.state=? ORDER BY s.received_at DESC, s.id DESC", (user_id, PENDING)).fetchall()
    return [dict(r) for r in rows]


def get_pending(user_id: int, suggestion_id: int) -> dict | None:
    with db.connect() as con:
        row = con.execute("SELECT * FROM interview_suggestions WHERE user_id=? AND id=? AND state=?",
                          (user_id, suggestion_id, PENDING)).fetchone()
    return dict(row) if row else None


def decide(user_id: int, suggestion_id: int, state: str) -> bool:
    with db.write_lock, db.connect() as con:
        cur = con.execute("UPDATE interview_suggestions SET state=? WHERE user_id=? AND id=? AND state=?",
                          (state, user_id, suggestion_id, PENDING))
        return cur.rowcount > 0


def delete_all(user_id: int) -> None:
    """Disconnecting Google forgets what was read from Gmail."""
    with db.write_lock, db.connect() as con:
        con.execute("DELETE FROM interview_suggestions WHERE user_id=?", (user_id,))
