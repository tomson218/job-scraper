"""Panel accounts with JWTs in cookies (Flask-JWT-Extended): register, log in, refresh, log out, current user.

Two tokens, both in HttpOnly, SameSite=Strict cookies that JavaScript cannot read:

* access token  – 15 minutes, path /api/, sent with every API request;
* refresh token – 30 days, path /api/auth/ (only refresh and logout see it); rotated on every use
  (scraper/accounts/refresh_tokens.py) and revoked on logout.

CSRF: double submit – requests that change something (POST/PUT/PATCH/DELETE) must repeat the value of the readable
csrf_access_token cookie (csrf_refresh_token for /auth/refresh) in the X-CSRF-TOKEN header.
Every other /api endpoint needs a valid access token (see `login_gate`); the exceptions are in PUBLIC_PATHS.
"""
from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

from flask import Blueprint, Flask, Response, current_app, jsonify, request
from flask_jwt_extended import (JWTManager, create_access_token, create_refresh_token, decode_token, get_current_user,
                                get_jwt, set_access_cookies, set_refresh_cookies, unset_jwt_cookies,
                                verify_jwt_in_request)
from jwt import PyJWTError

from scraper.settings import config
from scraper.accounts import refresh_tokens, secret_key, users
from scraper.common.predicates import is_none, is_present

bp = Blueprint("auth", __name__)

#: reachable without an access token: health check, the auth endpoints themselves, the API documentation, and the
#: page Google sends the browser back to (the strict login cookies do not come with it – a signed `state` says who)
PUBLIC_PATHS = ("/api/health", "/api/auth/", "/api/docs", "/api/openapi.yaml", "/api/google/callback")
ACCESS_TOKEN_LIFETIME = timedelta(minutes=15)
REFRESH_TOKEN_LIFETIME = timedelta(days=30)
#: HTTP 401 answers the frontend reacts to by refreshing the access token
NOT_LOGGED_IN = "log in first"
SESSION_EXPIRED = "session expired"


def is_api_path(path: str) -> bool:
    return path.startswith("/api/")


def is_public_path(path: str) -> bool:
    return path.startswith(PUBLIC_PATHS)


def requires_login(path: str) -> bool:
    return is_api_path(path) and not is_public_path(path)


def is_refused(outcome: refresh_tokens.Use) -> bool:
    return outcome in (refresh_tokens.Use.UNKNOWN, refresh_tokens.Use.REUSED)


def is_first_use(outcome: refresh_tokens.Use) -> bool:
    return outcome is refresh_tokens.Use.FIRST


def is_https_only() -> bool:
    """JOBS_COOKIE_SECURE=1 – cookies travel only over HTTPS (turn on when the panel is served over HTTPS)."""
    return os.environ.get("JOBS_COOKIE_SECURE", "").lower() in ("1", "true", "yes")


def _error(message: str, status: int = 401) -> tuple[Response, int]:
    return jsonify({"error": message}), status


def init_app(app: Flask) -> None:
    """Token and cookie settings, error answers, the user loader and the login gate in front of the API."""
    app.config.update(
        JWT_SECRET_KEY=secret_key.load(config.DATA_DIR),
        JWT_TOKEN_LOCATION=["cookies"],
        JWT_ACCESS_TOKEN_EXPIRES=ACCESS_TOKEN_LIFETIME,
        JWT_REFRESH_TOKEN_EXPIRES=REFRESH_TOKEN_LIFETIME,
        JWT_ACCESS_COOKIE_PATH="/api/",
        JWT_REFRESH_COOKIE_PATH="/api/auth/",
        JWT_COOKIE_SAMESITE="Strict",
        JWT_COOKIE_SECURE=is_https_only(),
        JWT_COOKIE_CSRF_PROTECT=True,
        JWT_SESSION_COOKIE=False,  # cookies survive closing the browser, until the token expires
    )
    jwt = JWTManager(app)

    @jwt.user_lookup_loader
    def load_user(_header: dict, payload: dict) -> dict | None:
        return users.get(payload["sub"])

    @jwt.unauthorized_loader
    def missing_token(_reason: str):
        return _error(NOT_LOGGED_IN)

    @jwt.invalid_token_loader
    def invalid_token(_reason: str):
        return _error(NOT_LOGGED_IN)

    @jwt.expired_token_loader
    def expired_token(_header: dict, _payload: dict):
        return _error(SESSION_EXPIRED)

    @jwt.user_lookup_error_loader
    def deleted_user(_header: dict, _payload: dict):
        return _error(NOT_LOGGED_IN)

    @app.before_request
    def login_gate():
        if requires_login(request.path):
            verify_jwt_in_request()  # raises -> the 401 answers above


def _expiry(token: str) -> tuple[str, datetime]:
    claims = decode_token(token)
    return claims["jti"], datetime.fromtimestamp(claims["exp"], timezone.utc)


def _with_tokens(response: Response, account: dict, *, new_refresh: bool = True) -> Response:
    """Sets a new access token (and a new refresh token, remembered for rotation) as cookies."""
    identity = str(account["id"])
    set_access_cookies(response, create_access_token(identity=identity))
    if new_refresh:
        refresh = create_refresh_token(identity=identity)
        jti, expires_at = _expiry(refresh)
        refresh_tokens.save(jti, account["id"], expires_at)
        set_refresh_cookies(response, refresh)
    return response


def _refresh_jti_from_cookie() -> str | None:
    """Id of the refresh token in the request's cookie (even an expired one), or None."""
    token = request.cookies.get(current_app.config["JWT_REFRESH_COOKIE_NAME"])
    if not is_present(token):
        return None
    try:
        return decode_token(token, allow_expired=True)["jti"]
    except PyJWTError:
        return None


@bp.get("/auth/me")
def me():
    verify_jwt_in_request(optional=True)  # an expired token still answers 401 "session expired"
    account = get_current_user()
    if is_none(account):
        return _error(NOT_LOGGED_IN)
    return jsonify(account)


@bp.post("/auth/register")
def register():
    body = request.get_json(silent=True) or {}
    try:
        account = users.register(body.get("email"), body.get("password"))
    except users.EmailTakenError as e:
        return _error(str(e), 409)
    except users.RegistrationError as e:
        return _error(str(e), 400)
    response = jsonify(account)
    response.status_code = 201
    return _with_tokens(response, account)


@bp.post("/auth/login")
def login():
    body = request.get_json(silent=True) or {}
    account = users.authenticate(body.get("email"), body.get("password"))
    if is_none(account):
        return _error("wrong e-mail or password")
    return _with_tokens(jsonify(account), account)


@bp.post("/auth/refresh")
def refresh():
    """New access token for a valid refresh token (cookie + X-CSRF-TOKEN = csrf_refresh_token)."""
    verify_jwt_in_request(refresh=True)
    outcome = refresh_tokens.use(get_jwt()["jti"])
    if is_refused(outcome):
        response, status = _error(NOT_LOGGED_IN)
        unset_jwt_cookies(response)
        return response, status
    account = get_current_user()
    return _with_tokens(jsonify(account), account, new_refresh=is_first_use(outcome))


@bp.post("/auth/logout")
def logout():
    """Revokes the refresh token and removes both cookies (works even with expired tokens)."""
    jti = _refresh_jti_from_cookie()
    if is_present(jti):
        refresh_tokens.revoke(jti)
    response = jsonify({"ok": True})
    unset_jwt_cookies(response)
    return response
