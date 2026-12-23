"""SQL of the Google integration: each account's Google tokens (table google_accounts)."""
from __future__ import annotations

from scraper.storage import db
from scraper.storage.db_time import now


def get_account(user_id: int) -> dict | None:
    """The account's Google link: email, refresh_token, access_token, expires_at, connected_at – or None."""
    with db.connect() as con:
        row = con.execute("SELECT * FROM google_accounts WHERE user_id=?", (user_id,)).fetchone()
    return dict(row) if row else None


def save_account(user_id: int, email: str, refresh_token: str, access_token: str, expires_at: float) -> None:
    """Connecting (again) replaces the previous link."""
    with db.write_lock, db.connect() as con:
        con.execute("INSERT INTO google_accounts(user_id, email, refresh_token, access_token, expires_at, connected_at) "
                    "VALUES(?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email, "
                    "refresh_token=excluded.refresh_token, access_token=excluded.access_token, "
                    "expires_at=excluded.expires_at, connected_at=excluded.connected_at",
                    (user_id, email, refresh_token, access_token, expires_at, now()))


def save_access_token(user_id: int, access_token: str, expires_at: float) -> None:
    with db.write_lock, db.connect() as con:
        con.execute("UPDATE google_accounts SET access_token=?, expires_at=? WHERE user_id=?",
                    (access_token, expires_at, user_id))


def offers_to_rank(user_id: int) -> list[dict]:
    """Offers the top-offers e-mail may list: online, not a duplicate, not dropped and not applied to yet."""
    with db.connect() as con:
        rows = con.execute(f"SELECT * FROM {db.offers_of(user_id)} WHERE dup_of IS NULL "
                           "AND status IN ('new','interesting') ORDER BY first_seen DESC").fetchall()
    return [dict(r) for r in rows]


def applied_offers(user_id: int) -> list[dict]:
    """Offers the user applied to (or has an interview for) – the companies whose e-mails may invite to one."""
    with db.connect() as con:
        rows = con.execute(f"SELECT uid, title, company, interview_at FROM {db.offers_of(user_id)} "
                           "WHERE dup_of IS NULL AND status IN ('applied','interview') AND COALESCE(company,'') != ''"
                           ).fetchall()
    return [dict(r) for r in rows]


def delete_account(user_id: int) -> None:
    with db.write_lock, db.connect() as con:
        con.execute("DELETE FROM google_accounts WHERE user_id=?", (user_id,))
