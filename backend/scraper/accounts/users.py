"""Panel accounts: registration, password check, lookup, roles. Passwords are kept only as salted hashes (werkzeug).

Roles: ADMIN may change the offers every account shares (fetch them, check them online, edit them, manage roles);
USER only changes their own state of an offer (status, star, note...). The first account ever registered is an admin,
and there is always at least one.
"""
from __future__ import annotations

import re
import sqlite3

from werkzeug.security import check_password_hash, generate_password_hash

from scraper.storage import db
from scraper.common.predicates import is_none
from scraper.storage.db_time import now

MIN_PASSWORD_LENGTH = 8
MAX_PASSWORD_LENGTH = 200
MAX_EMAIL_LENGTH = 254
ADMIN = "admin"
USER = "user"
ROLES = (ADMIN, USER)
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
#: checked against when the e-mail is unknown, so a wrong e-mail takes as long as a wrong password
_DUMMY_HASH = generate_password_hash("not-a-real-password")


class RegistrationError(ValueError):
    """The e-mail or password cannot be used; the message is shown to the user."""


class EmailTakenError(RegistrationError):
    """An account with this e-mail already exists."""


class RoleError(ValueError):
    """The role cannot be given or taken away; the message is shown to the user."""


def is_known_role(role: object) -> bool:
    return role in ROLES


def is_admin_role(role: object) -> bool:
    return role == ADMIN


def normalize_email(email: object) -> str:
    return str(email or "").strip().lower()


def is_valid_email(email: str) -> bool:
    return len(email) <= MAX_EMAIL_LENGTH and bool(_EMAIL.match(email))


def is_long_enough(password: str) -> bool:
    return len(password) >= MIN_PASSWORD_LENGTH


def is_short_enough(password: str) -> bool:
    return len(password) <= MAX_PASSWORD_LENGTH


def _public(row: sqlite3.Row) -> dict:
    """The account as the API returns it – never the password hash."""
    return {"id": row["id"], "email": row["email"], "created_at": row["created_at"], "role": row["role"]}


def _validate(email: str, password: str) -> None:
    if not is_valid_email(email):
        raise RegistrationError("enter a valid e-mail address")
    if not is_long_enough(password):
        raise RegistrationError(f"the password must have at least {MIN_PASSWORD_LENGTH} characters")
    if not is_short_enough(password):
        raise RegistrationError(f"the password can have at most {MAX_PASSWORD_LENGTH} characters")


def _has_admin(con: sqlite3.Connection) -> bool:
    return con.execute("SELECT 1 FROM users WHERE role=?", (ADMIN,)).fetchone() is not None


def _admin_count(con: sqlite3.Connection) -> int:
    return con.execute("SELECT COUNT(*) FROM users WHERE role=?", (ADMIN,)).fetchone()[0]


def is_last_admin(con: sqlite3.Connection, row: sqlite3.Row) -> bool:
    return is_admin_role(row["role"]) and _admin_count(con) <= 1


def register(email: object, password: object) -> dict:
    """Creates an account. Raises RegistrationError (bad input) or EmailTakenError."""
    address, secret = normalize_email(email), str(password or "")
    _validate(address, secret)
    try:
        with db.connect() as con:
            role = USER if _has_admin(con) else ADMIN  # the first account of an install runs it
            cur = con.execute("INSERT INTO users(email, password_hash, created_at, role) VALUES(?,?,?,?)",
                              (address, generate_password_hash(secret), now(), role))
            row = con.execute("SELECT * FROM users WHERE id=?", (cur.lastrowid,)).fetchone()
    except sqlite3.IntegrityError as e:
        raise EmailTakenError("an account with this e-mail already exists") from e
    return _public(row)


def authenticate(email: object, password: object) -> dict | None:
    """The account when the e-mail and password match, otherwise None."""
    with db.connect() as con:
        row = con.execute("SELECT * FROM users WHERE email=?", (normalize_email(email),)).fetchone()
    if is_none(row):
        check_password_hash(_DUMMY_HASH, str(password or ""))
        return None
    if not check_password_hash(row["password_hash"], str(password or "")):
        return None
    return _public(row)


def get(user_id: object) -> dict | None:
    """The account with this id (the JWT's subject), or None when it no longer exists."""
    try:
        uid = int(str(user_id))
    except ValueError:
        return None
    with db.connect() as con:
        row = con.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    return None if is_none(row) else _public(row)


def all_ids() -> list[int]:
    """Ids of every account, oldest first – the background jobs run once for each."""
    with db.connect() as con:
        return [r["id"] for r in con.execute("SELECT id FROM users ORDER BY id")]


def is_admin(user_id: int) -> bool:
    """True when the account exists and is an admin."""
    account = get(user_id)
    return account is not None and is_admin_role(account["role"])


def all_accounts() -> list[dict]:
    """Every account (never the password hashes), oldest first – for the admin's account list."""
    with db.connect() as con:
        return [_public(r) for r in con.execute("SELECT * FROM users ORDER BY id")]


def set_role(user_id: int, role: object) -> dict | None:
    """Gives the account `role`. None = no such account. Raises RoleError for an unknown role or the last admin."""
    if not is_known_role(role):
        raise RoleError(f"the role must be one of: {', '.join(ROLES)}")
    with db.connect() as con:
        row = con.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone()
        if is_none(row):
            return None
        if is_last_admin(con, row) and not is_admin_role(role):
            raise RoleError("the panel needs at least one admin")
        con.execute("UPDATE users SET role=? WHERE id=?", (role, user_id))
        return _public(con.execute("SELECT * FROM users WHERE id=?", (user_id,)).fetchone())
