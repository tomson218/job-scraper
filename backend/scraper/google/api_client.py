"""Calls to Google APIs on behalf of one account: keeps its access token fresh and turns failures into GoogleError."""
from __future__ import annotations

import time
from typing import Callable

import requests

from scraper.google import client_secret, oauth
from scraper.google.oauth import GoogleError
from scraper.storage import db_google

NOT_CONNECTED = "Google is not connected – connect it in Settings"
NOT_CONFIGURED = "no Google OAuth client – save it as data/google_client_secret.json"
#: statuses a caller may expect and handle itself (e.g. 404 = the calendar event does not exist yet)
NO_ERROR = (200, 201, 204)


def is_connected(user_id: int) -> bool:
    return db_google.get_account(user_id) is not None


def _error_text(response: requests.Response) -> str:
    try:
        error = response.json().get("error") or {}
    except ValueError:
        return f"HTTP {response.status_code}"
    return str(error.get("message") if isinstance(error, dict) else error) or f"HTTP {response.status_code}"


def is_expected(response: requests.Response, allowed: tuple[int, ...]) -> bool:
    return response.status_code in NO_ERROR or response.status_code in allowed


class GoogleApi:
    """`session` and `clock` are replaced in tests."""

    def __init__(self, user_id: int, session: requests.Session | None = None,
                 clock: Callable[[], float] = time.time):
        self.user_id = user_id
        self.session = session or oauth.new_session()
        self.clock = clock

    def _account(self) -> dict:
        account = db_google.get_account(self.user_id)
        if account is None:
            raise GoogleError(NOT_CONNECTED)
        return account

    def _is_fresh(self, account: dict) -> bool:
        return bool(account["access_token"]) and account["expires_at"] > self.clock()

    def _refreshed_token(self, account: dict) -> str:
        client = client_secret.load()
        if client is None:
            raise GoogleError(NOT_CONFIGURED)
        tokens = oauth.refresh(self.session, client, account["refresh_token"])
        db_google.save_access_token(self.user_id, tokens["access_token"], oauth.expires_at(tokens, self.clock))
        return tokens["access_token"]

    def access_token(self) -> str:
        account = self._account()
        return account["access_token"] if self._is_fresh(account) else self._refreshed_token(account)

    def call(self, method: str, url: str, *, allowed: tuple[int, ...] = (), **kwargs) -> requests.Response:
        """One request with the account's token; any other status than 2xx and `allowed` raises GoogleError."""
        headers = {**kwargs.pop("headers", {}), "Authorization": f"Bearer {self.access_token()}"}
        try:
            response = self.session.request(method, url, headers=headers, timeout=oauth.TIMEOUT_SECONDS, **kwargs)
        except requests.RequestException as e:
            raise GoogleError(f"could not reach Google ({type(e).__name__})") from e
        if not is_expected(response, allowed):
            raise GoogleError(f"Google refused the request: {_error_text(response)}")
        return response

    def json(self, method: str, url: str, **kwargs) -> dict:
        return self.call(method, url, **kwargs).json()
