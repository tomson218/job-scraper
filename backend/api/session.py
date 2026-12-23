"""The logged-in account of a request: its id, its settings, whether it is an admin."""
from __future__ import annotations

from functools import wraps
from typing import Callable

from flask import jsonify
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request

from scraper.accounts import users
from scraper.common.predicates import is_present
from scraper.settings import settings_store


class NoUserError(RuntimeError):
    """An endpoint asked for the logged-in account where there is none – a bug (never fall back to an account)."""


def current_user_id() -> int:
    """The logged-in account (JWT subject). Every /api endpoint behind the login gate has one."""
    verify_jwt_in_request(optional=True)  # already verified by the login gate; outside it there is no account
    identity = get_jwt_identity()
    if not is_present(identity):
        raise NoUserError("no logged-in account for this request")
    return int(identity)


#: HTTP 403 answer when a plain user asks for something only an admin may do
ADMIN_ONLY = "only an admin can change the shared offers"


def is_current_admin() -> bool:
    """The logged-in account is an admin (read from the database, so a changed role counts at once)."""
    return users.is_admin(current_user_id())


def admin_required(view: Callable) -> Callable:
    """Endpoint only for admins: anyone else gets 403 (the login gate has already answered 401 to strangers)."""
    @wraps(view)
    def guarded(*args, **kwargs):
        if not is_current_admin():
            return jsonify({"error": ADMIN_ONLY}), 403
        return view(*args, **kwargs)
    return guarded


def user_cfg() -> dict:
    """The logged-in account's own settings (their user_settings row, merged over the defaults)."""
    return settings_store.load(current_user_id())
