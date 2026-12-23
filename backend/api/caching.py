"""Redis cache in front of the offer reads (scraper/storage/offer_cache.py): the decorator for GET endpoints and the hook
that marks an account's cached answers out of date after any change they make.

Answers carry `X-Cache: HIT` (from Redis) or `MISS` (from the database, now saved); none when the cache is off.
"""
from __future__ import annotations

from functools import wraps
from typing import Callable
from urllib.parse import urlencode

from flask import Flask, Response, make_response, request

from api.auth import requires_login
from api.session import current_user_id
from scraper.storage import offer_cache

CHANGING_METHODS = ("POST", "PUT", "PATCH", "DELETE")


def is_changing_request(method: str) -> bool:
    return method in CHANGING_METHODS


def is_success(response: Response) -> bool:
    return 200 <= response.status_code < 300


def is_ok(response: Response) -> bool:
    return response.status_code == 200


def _request_key() -> str:
    """The path and the query parameters in a fixed order (?a=1&b=2 and ?b=2&a=1 are the same request)."""
    return f"{request.path}?{urlencode(sorted(request.args.items(multi=True)))}"


def cached_read(view: Callable) -> Callable:
    """Serves the logged-in account's answer from Redis when the data has not changed since it was saved."""
    @wraps(view)
    def cached(*args, **kwargs):
        store = offer_cache.get()
        key = store.key_for(current_user_id(), _request_key()) if store.is_on else None
        if key is None:
            return view(*args, **kwargs)
        body = store.read(key)
        if body is not None:
            return Response(body, mimetype="application/json", headers={"X-Cache": "HIT"})
        response = make_response(view(*args, **kwargs))
        if is_ok(response):
            store.save(key, response.get_data(as_text=True))
        response.headers["X-Cache"] = "MISS"
        return response
    return cached


def init_app(app: Flask) -> None:
    """After a successful change by a logged-in account, their cached answers are out of date."""
    @app.after_request
    def forget_changed(response: Response) -> Response:
        if is_changing_request(request.method) and is_success(response) and requires_login(request.path):
            offer_cache.get().user_changed(current_user_id())
        return response
