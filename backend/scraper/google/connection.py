"""Connecting an account to its Google account and disconnecting it."""
from __future__ import annotations

import requests

from scraper.google import client_secret, gmail, oauth
from scraper.google.api_client import NOT_CONFIGURED, GoogleApi
from scraper.google.oauth import GoogleError
from scraper.storage import db_google, db_suggestions

MISSING_SCOPES = "allow every permission on Google's consent screen (Gmail and Calendar) – connect again"


def status(user_id: int) -> dict:
    """For the panel – never the tokens."""
    account = db_google.get_account(user_id) or {}
    return {"configured": client_secret.load() is not None, "connected": bool(account),
            "email": account.get("email") or "", "connected_at": account.get("connected_at") or ""}


def connect(user_id: int, code: str, redirect_uri: str, session: requests.Session | None = None) -> str:
    """The code Google sent to the callback → tokens saved for `user_id`. Returns the Google address."""
    client = client_secret.load()
    if client is None:
        raise GoogleError(NOT_CONFIGURED)
    session = session or oauth.new_session()
    tokens = oauth.exchange(session, client, code, redirect_uri)
    if not oauth.has_all_scopes(tokens):
        oauth.revoke(session, tokens["refresh_token"])
        raise GoogleError(MISSING_SCOPES)
    db_google.save_account(user_id, "", tokens["refresh_token"], tokens["access_token"], oauth.expires_at(tokens))
    email = gmail.address(GoogleApi(user_id, session))
    db_google.save_account(user_id, email, tokens["refresh_token"], tokens["access_token"], oauth.expires_at(tokens))
    return email


def disconnect(user_id: int, session: requests.Session | None = None) -> None:
    """Revokes the access at Google (best effort) and forgets the tokens and the suggestions read from Gmail."""
    account = db_google.get_account(user_id)
    if account is not None:
        oauth.revoke(session or oauth.new_session(), account["refresh_token"])
    db_google.delete_account(user_id)
    db_suggestions.delete_all(user_id)
