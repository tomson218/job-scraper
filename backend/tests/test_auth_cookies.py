"""JWT cookies of the panel: CSRF, expiry, refresh-token rotation and reuse, logout, HTTPS."""
from __future__ import annotations

from conftest import TEST_EMAIL, TEST_PASSWORD

from datetime import timedelta
from flask_jwt_extended import create_access_token

from scraper.storage import db
from scraper.accounts import refresh_tokens, users

NEW_EMAIL = "new.user@example.com"

NEW_PASSWORD = "a long enough password"


def _set_cookies(response) -> dict[str, str]:
    """Set-Cookie headers by cookie name."""
    return {h.split("=", 1)[0]: h for h in response.headers.getlist("Set-Cookie")}


def _refresh_cookie(browser) -> tuple[str, str]:
    """The refresh token and its CSRF value – what a second tab (or a thief) would send again."""
    return (browser.get_cookie("refresh_token_cookie", path="/api/auth/").value,
            browser.get_cookie("csrf_refresh_token").value)


def _replay(browser, cookie: tuple[str, str]) -> None:
    token, csrf = cookie
    browser.set_cookie("refresh_token_cookie", token, path="/api/auth/")
    browser.set_cookie("csrf_refresh_token", csrf)


def test_login_sets_httponly_strict_token_cookies_and_readable_csrf_cookies(app):
    users.register(NEW_EMAIL, NEW_PASSWORD)

    login = app.test_client().post("/api/auth/login", json={"email": NEW_EMAIL, "password": NEW_PASSWORD})

    cookies = _set_cookies(login)

    result = {name: ("HttpOnly" in h, "SameSite=Strict" in h, h.split("Path=")[1].split(";")[0])
              for name, h in cookies.items()}
    expected = {"access_token_cookie": (True, True, "/api/"), "refresh_token_cookie": (True, True, "/api/auth/"),
                "csrf_access_token": (False, True, "/"), "csrf_refresh_token": (False, True, "/")}
    assert result == expected


def test_change_without_the_csrf_header_is_refused(client):
    with_header = client.post("/api/seen")
    without_header = client.post("/api/seen", headers={"X-CSRF-TOKEN": ""})

    result = (with_header.status_code, without_header.status_code, without_header.get_json())
    expected = (200, 401, {"error": "log in first"})
    assert result == expected


def test_expired_access_token_answers_session_expired_and_refresh_fixes_it(app, client):
    account = users.authenticate(TEST_EMAIL, TEST_PASSWORD)
    with app.app_context():
        stale = create_access_token(identity=str(account["id"]), expires_delta=timedelta(seconds=-1))
    client.set_cookie("access_token_cookie", stale, path="/api/")

    expired = client.get("/api/meta")
    refreshed = client.post("/api/auth/refresh")
    after = client.get("/api/meta")

    result = (expired.status_code, expired.get_json()["error"], refreshed.get_json()["email"], after.status_code)
    expected = (401, "session expired", TEST_EMAIL, 200)
    assert result == expected


def test_refresh_rotates_the_refresh_token(client):
    before = _refresh_cookie(client)

    response = client.post("/api/auth/refresh")

    result = (response.status_code, _refresh_cookie(client) != before)
    expected = (200, True)
    assert result == expected


def test_reusing_an_old_refresh_token_ends_every_session(client, monkeypatch):
    stolen = _refresh_cookie(client)
    client.post("/api/auth/refresh")
    monkeypatch.setattr(refresh_tokens, "REUSE_GRACE", timedelta(0))

    _replay(client, stolen)
    reuse = client.post("/api/auth/refresh")
    with db.connect() as con:
        active = con.execute("SELECT COUNT(*) FROM refresh_tokens WHERE revoked_at IS NULL").fetchone()[0]

    result = (reuse.status_code, active)
    expected = (401, 0)
    assert result == expected


def test_parallel_refresh_within_the_grace_period_gets_an_access_token(client):
    old = _refresh_cookie(client)
    client.post("/api/auth/refresh")

    _replay(client, old)
    second = client.post("/api/auth/refresh")

    result = (second.status_code, "refresh_token_cookie" in _set_cookies(second))
    expected = (200, False)
    assert result == expected


def test_logout_revokes_the_refresh_token_and_clears_the_cookies(client):
    token = _refresh_cookie(client)

    client.post("/api/auth/logout")
    _replay(client, token)
    refresh = client.post("/api/auth/refresh")

    result = (client.get("/api/meta").status_code, refresh.status_code)
    expected = (401, 401)
    assert result == expected


def test_refresh_without_a_refresh_token_is_refused(anonymous_client):
    response = anonymous_client.post("/api/auth/refresh")

    result = (response.status_code, response.get_json())
    expected = (401, {"error": "log in first"})
    assert result == expected


def test_forged_token_is_refused(anonymous_client):
    anonymous_client.set_cookie("access_token_cookie", "not.a.jwt", path="/api/")

    result = anonymous_client.get("/api/meta").status_code
    expected = 401
    assert result == expected


def test_cookies_are_https_only_when_asked(app, monkeypatch):
    monkeypatch.setenv("JOBS_COOKIE_SECURE", "1")
    from api import create_app
    secure_app = create_app(frontend_dist=app.config["FRONTEND_DIST"])
    users.register(NEW_EMAIL, NEW_PASSWORD)

    cookies = _set_cookies(secure_app.test_client().post("/api/auth/login",
                                                         json={"email": NEW_EMAIL, "password": NEW_PASSWORD}))

    result = all("Secure" in h for h in cookies.values())
    expected = True
    assert result == expected
