"""Connecting Google: the user's OAuth client, the consent link, the callback, refreshing tokens, disconnecting."""
from __future__ import annotations

from urllib.parse import parse_qs, urlparse

import pytest
from conftest import USER
from google_fake import ME, FakeGoogle, connect, save_client

from scraper.google import client_secret, oauth
from scraper.google.api_client import GoogleApi
from scraper.google.oauth import GoogleError
from scraper.storage import db_google

TOKENS = {"access_token": "access-1", "refresh_token": "refresh-1", "expires_in": 3600, "scope": " ".join(oauth.SCOPES)}


@pytest.fixture
def google(monkeypatch):
    fake = FakeGoogle({("POST", oauth.TOKEN_URL): (200, TOKENS)})
    monkeypatch.setattr(oauth, "new_session", lambda: fake)
    return fake


def _query(url: str) -> dict:
    return {k: v[0] for k, v in parse_qs(urlparse(url).query).items()}


def _consent(client) -> dict:
    return _query(client.post("/api/google/connect").get_json()["url"])


def test_client_secret_of_a_desktop_or_web_client_is_read(tmp_path):
    save_client(tmp_path)

    result = client_secret.load()

    expected = {"client_id": "id-123.apps.googleusercontent.com", "client_secret": "s3cret"}
    assert result == expected


def test_missing_or_broken_client_secret_means_not_configured(tmp_path):
    (tmp_path / client_secret.FILE_NAME).write_text("{not json", encoding="utf-8")

    result = client_secret.load()

    assert result is None


def test_status_tells_what_to_register_and_never_the_tokens(client, tmp_path):
    save_client(tmp_path)
    connect(USER)

    result = client.get("/api/google/status").get_json()

    expected = {"configured": True, "connected": True, "email": ME, "connected_at": result["connected_at"],
                "redirect_uri": "http://localhost/api/google/callback"}
    assert result == expected


def test_consent_link_asks_for_gmail_and_calendar_offline(client, tmp_path):
    save_client(tmp_path)

    query = _consent(client)

    result = (query["client_id"], query["scope"].split(), query["access_type"], query["redirect_uri"])
    expected = ("id-123.apps.googleusercontent.com", list(oauth.SCOPES), "offline", "http://localhost/api/google/callback")
    assert result == expected


def test_connect_without_a_client_secret_says_what_to_do(client):
    response = client.post("/api/google/connect")

    result = (response.status_code, "google_client_secret.json" in response.get_json()["error"])
    expected = (400, True)
    assert result == expected


def test_callback_saves_the_tokens_and_goes_back_to_settings(client, tmp_path, google):
    save_client(tmp_path)
    state = _consent(client)["state"]
    client.delete_cookie("access_token_cookie", path="/api/")  # SameSite=Strict: not sent on Google's redirect

    response = client.get(f"/api/google/callback?code=abc&state={state}")

    account = db_google.get_account(USER)
    result = (response.status_code, _query(response.location), account["email"], account["refresh_token"])
    expected = (302, {"google": "connected", "email": ME}, ME, "refresh-1")
    assert result == expected


def test_callback_needs_no_login_cookie_but_the_same_browser(app, client, tmp_path, google):
    save_client(tmp_path)
    state = _consent(client)["state"]
    other_browser = app.test_client()

    response = other_browser.get(f"/api/google/callback?code=abc&state={state}")

    result = (_query(response.location)["google"], db_google.get_account(USER))
    expected = ("error", None)
    assert result == expected


def test_callback_with_a_forged_state_connects_nobody(client, tmp_path, google):
    save_client(tmp_path)
    _consent(client)

    response = client.get("/api/google/callback?code=abc&state=forged")

    result = (_query(response.location)["google"], db_google.get_account(USER))
    expected = ("error", None)
    assert result == expected


def test_cancelled_consent_goes_back_with_the_reason(client):
    response = client.get("/api/google/callback?error=access_denied")

    result = _query(response.location)
    expected = {"google": "error", "message": "Google: access_denied"}
    assert result == expected


def test_unticked_permission_is_refused_and_revoked(client, tmp_path, google):
    save_client(tmp_path)
    google.routes[("POST", oauth.TOKEN_URL)] = (200, {**TOKENS, "scope": oauth.SCOPES[0]})
    state = _consent(client)["state"]

    response = client.get(f"/api/google/callback?code=abc&state={state}")

    result = (_query(response.location)["google"], db_google.get_account(USER), google.urls("POST")[-1])
    expected = ("error", None, oauth.REVOKE_URL)
    assert result == expected


def test_expired_access_token_is_refreshed_and_saved(tmp_path):
    save_client(tmp_path)
    connect(USER, expires_in=-10)
    fake = FakeGoogle({("POST", oauth.TOKEN_URL): (200, {"access_token": "access-2", "expires_in": 3600})})

    GoogleApi(USER, fake).call("GET", "https://gmail.googleapis.com/gmail/v1/users/me/profile")

    result = (fake.calls[-1][2]["headers"]["Authorization"], db_google.get_account(USER)["access_token"])
    expected = ("Bearer access-2", "access-2")
    assert result == expected


def test_revoked_access_asks_to_connect_again(tmp_path):
    save_client(tmp_path)
    connect(USER, expires_in=-10)
    fake = FakeGoogle({("POST", oauth.TOKEN_URL): (400, {"error": "invalid_grant"})})

    with pytest.raises(GoogleError) as error:
        GoogleApi(USER, fake).access_token()

    result = str(error.value)
    expected = "Google refused the sign-in: invalid_grant – connect Google again"
    assert result == expected


def test_an_error_answer_from_google_becomes_a_readable_message():
    connect(USER)
    fake = FakeGoogle({("GET", "/profile"): (403, {"error": {"message": "Gmail API has not been used"}})})

    with pytest.raises(GoogleError) as error:
        GoogleApi(USER, fake).call("GET", "https://gmail.googleapis.com/gmail/v1/users/me/profile")

    result = str(error.value)
    expected = "Google refused the request: Gmail API has not been used"
    assert result == expected


def test_disconnect_revokes_and_forgets_the_tokens(client, google):
    connect(USER)

    client.delete("/api/google/connection")

    result = (db_google.get_account(USER), google.urls("POST"))
    expected = (None, [oauth.REVOKE_URL])
    assert result == expected
