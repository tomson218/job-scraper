"""Refresh tokens handed out to browsers – only their ids (jti) are stored, never the tokens.

Every refresh token works once: using it revokes it and a new one is issued (rotation). Using a revoked one again means
it was probably copied, so every session of that account is ended – except within REUSE_GRACE right after rotation,
when two tabs of the same browser simply refreshed at the same moment. A token revoked by logout gets no grace.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from enum import Enum

from scraper.storage import db
from scraper.common.predicates import is_none, is_present
from scraper.storage.db_time import now

REUSE_GRACE = timedelta(seconds=30)


class Use(Enum):
    FIRST = "first"          # valid, now revoked – issue a new pair
    RACE = "race"            # revoked moments ago by a parallel refresh – issue only a new access token
    REUSED = "reused"        # revoked earlier – refuse; every session of the account has been ended
    UNKNOWN = "unknown"      # never issued here, or expired – refuse


def _iso(moment: datetime) -> str:
    return moment.astimezone(timezone.utc).isoformat(timespec="seconds")


def is_expired(row) -> bool:
    return row["expires_at"] <= now()


def is_revoked(row) -> bool:
    return is_present(row["revoked_at"])


def is_rotated(row) -> bool:
    return bool(row["rotated"])


def is_within_grace(row) -> bool:
    return datetime.fromisoformat(row["revoked_at"]) >= datetime.now(timezone.utc) - REUSE_GRACE


def save(jti: str, user_id: int, expires_at: datetime) -> None:
    """Remembers a newly issued refresh token and forgets the long-expired ones."""
    with db.connect() as con:
        con.execute("DELETE FROM refresh_tokens WHERE expires_at <= ?", (now(),))
        con.execute("INSERT INTO refresh_tokens(jti, user_id, expires_at) VALUES(?,?,?)",
                    (jti, user_id, _iso(expires_at)))


def use(jti: str) -> Use:
    """Spends a refresh token (see the module docstring for the outcomes)."""
    with db.connect() as con:
        row = con.execute("SELECT * FROM refresh_tokens WHERE jti=?", (jti,)).fetchone()
        if is_none(row) or is_expired(row):
            return Use.UNKNOWN
        if not is_revoked(row):
            con.execute("UPDATE refresh_tokens SET revoked_at=?, rotated=1 WHERE jti=?", (now(), jti))
            return Use.FIRST
        if is_rotated(row) and is_within_grace(row):
            return Use.RACE
        con.execute("UPDATE refresh_tokens SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL",
                    (now(), row["user_id"]))
        return Use.REUSED


def revoke(jti: str) -> None:
    """Logout: this refresh token can no longer be used."""
    with db.connect() as con:
        con.execute("UPDATE refresh_tokens SET revoked_at=? WHERE jti=? AND revoked_at IS NULL", (now(), jti))
