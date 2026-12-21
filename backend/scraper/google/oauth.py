"""OAuth 2.0 with Google (authorization code flow): the consent link, exchanging the code, refreshing, revoking."""
from __future__ import annotations

import time
from typing import Callable
from urllib.parse import urlencode

import requests

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
REVOKE_URL = "https://oauth2.googleapis.com/revoke"
SCOPES = (
    "https://www.googleapis.com/auth/gmail.send",       # the top-offers e-mail
    "https://www.googleapis.com/auth/gmail.readonly",   # finding interview invitations
    "https://www.googleapis.com/auth/calendar.events",  # interview events
)
TIMEOUT_SECONDS = 20
#: an access token is refreshed this many seconds before Google says it expires
EXPIRY_MARGIN = 60


class GoogleError(Exception):
    """Google refused or could not be reached – the message is shown in the panel / log."""


def new_session() -> requests.Session:
    return requests.Session()


def auth_url(client: dict, redirect_uri: str, state: str) -> str:
    """offline + consent: Google returns a refresh token, so background jobs work without the user."""
    return AUTH_URL + "?" + urlencode({
        "client_id": client["client_id"], "redirect_uri": redirect_uri, "response_type": "code",
        "scope": " ".join(SCOPES), "access_type": "offline", "prompt": "consent", "state": state,
        "include_granted_scopes": "true",
    })


def is_refused(response: requests.Response) -> bool:
    return response.status_code >= 400


def _reason(response: requests.Response) -> str:
    try:
        body = response.json()
    except ValueError:
        return f"HTTP {response.status_code}"
    return str(body.get("error_description") or body.get("error") or f"HTTP {response.status_code}")


def _post_token(session: requests.Session, data: dict) -> dict:
    try:
        response = session.post(TOKEN_URL, data=data, timeout=TIMEOUT_SECONDS)
    except requests.RequestException as e:
        raise GoogleError(f"could not reach Google ({type(e).__name__})") from e
    if is_refused(response):
        raise GoogleError(f"Google refused the sign-in: {_reason(response)} – connect Google again")
    return response.json()


def expires_at(tokens: dict, clock: Callable[[], float] = time.time) -> float:
    return clock() + float(tokens.get("expires_in") or 0) - EXPIRY_MARGIN


def exchange(session: requests.Session, client: dict, code: str, redirect_uri: str) -> dict:
    """The code from the callback → {access_token, refresh_token, expires_in, scope}."""
    tokens = _post_token(session, {**client, "code": code, "redirect_uri": redirect_uri,
                                   "grant_type": "authorization_code"})
    if not tokens.get("refresh_token"):
        raise GoogleError("Google sent no refresh token – remove the app's access in your Google account and connect again")
    return tokens


def has_all_scopes(tokens: dict) -> bool:
    granted = set(str(tokens.get("scope") or "").split())
    return granted.issuperset(SCOPES)


def refresh(session: requests.Session, client: dict, refresh_token: str) -> dict:
    """A new access token → {access_token, expires_in}."""
    return _post_token(session, {**client, "refresh_token": refresh_token, "grant_type": "refresh_token"})


def revoke(session: requests.Session, token: str) -> None:
    """Best effort: disconnecting works locally even when Google cannot be reached."""
    try:
        session.post(REVOKE_URL, data={"token": token}, timeout=TIMEOUT_SECONDS)
    except requests.RequestException:
        pass
