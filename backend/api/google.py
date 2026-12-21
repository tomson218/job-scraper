"""Google integration: connecting the account (OAuth), its status, disconnecting, sending the top offers now.

Connecting: the panel asks POST /google/connect for Google's consent link (and gets a short-lived nonce cookie), the
browser goes to Google, Google sends it back to GET /google/callback with a code and the signed `state`; the callback
saves the tokens and redirects to the Settings page with ?google=connected or ?google=error&message=...
"""
from __future__ import annotations

import secrets
from urllib.parse import urlencode

from flask import Blueprint, current_app, jsonify, redirect, request
from itsdangerous import BadSignature, URLSafeTimedSerializer

from api.auth import is_https_only
from api.session import current_user_id, user_cfg
from scraper.common.predicates import is_present
from scraper.google import client_secret, connection, google_settings, oauth, top_offers
from scraper.google.api_client import NOT_CONFIGURED, GoogleApi
from scraper.google.google_jobs import panel_url
from scraper.google.oauth import GoogleError

bp = Blueprint("google", __name__)

NONCE_COOKIE = "google_oauth_nonce"
CALLBACK_PATH = "/api/google/callback"
STATE_LIFETIME_SECONDS = 600
SETTINGS_PAGE = "/settings"


def _serializer() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(current_app.config["JWT_SECRET_KEY"], salt="google-oauth")


def redirect_uri() -> str:
    """Register this address in the OAuth client ("Authorized redirect URIs")."""
    return request.host_url.rstrip("/") + CALLBACK_PATH


@bp.get("/google/status")
def status():
    return jsonify({**connection.status(current_user_id()), "redirect_uri": redirect_uri()})


@bp.post("/google/connect")
def connect():
    """Google's consent link for the logged-in account; the nonce cookie ties the callback to this browser."""
    client = client_secret.load()
    if client is None:
        return jsonify({"error": NOT_CONFIGURED}), 400
    nonce = secrets.token_urlsafe(24)
    state = _serializer().dumps({"user": current_user_id(), "nonce": nonce})
    response = jsonify({"url": oauth.auth_url(client, redirect_uri(), state)})
    response.set_cookie(NONCE_COOKIE, nonce, max_age=STATE_LIFETIME_SECONDS, path=CALLBACK_PATH, httponly=True,
                        samesite="Lax", secure=is_https_only())
    return response


def _back_to_settings(**params: str):
    response = redirect(f"{SETTINGS_PAGE}?{urlencode({'google': 'error', **params})}")
    response.delete_cookie(NONCE_COOKIE, path=CALLBACK_PATH)
    return response


def is_same_browser(state: dict) -> bool:
    return is_present(state.get("nonce")) and state.get("nonce") == request.cookies.get(NONCE_COOKIE)


def _user_from_state() -> int:
    """The account that asked for the link – the state must be ours, fresh and from this browser."""
    try:
        state = _serializer().loads(request.args.get("state") or "", max_age=STATE_LIFETIME_SECONDS)
    except BadSignature as e:
        raise GoogleError("the sign-in link expired or is not valid – try again") from e
    if not is_same_browser(state):
        raise GoogleError("finish connecting in the browser that started it")
    return int(state["user"])


@bp.get("/google/callback")
def callback():
    if is_present(request.args.get("error")):
        return _back_to_settings(message=f"Google: {request.args['error']}")
    try:
        email = connection.connect(_user_from_state(), request.args.get("code") or "", redirect_uri())
    except GoogleError as e:
        return _back_to_settings(message=str(e))
    return _back_to_settings(google="connected", email=email)


@bp.delete("/google/connection")
def disconnect():
    connection.disconnect(current_user_id())
    return jsonify({"ok": True})


@bp.post("/google/top-offers")
def send_top_offers():
    """Sends the top-offers e-mail now (the same as after a fetch, even when the list did not change)."""
    cfg = user_cfg()
    settings = google_settings.normalize(cfg.get("google"))
    try:
        result = top_offers.send_now(GoogleApi(current_user_id()), cfg, settings["top_count"], panel_url(cfg))
    except GoogleError as e:
        return jsonify({"error": str(e)}), 400
    return jsonify(result)
