"""Panel HTTP API (Flask). Every entity has its own module (Blueprint):

    health.py    GET  /api/health
    auth.py      /api/auth/register, /api/auth/login, /api/auth/refresh, /api/auth/logout, /api/auth/me
                 (accounts, JWTs in HttpOnly cookies; the rest of /api needs a valid access token)
                 (/api/scrape, /api/scrape/stop, /api/alive and PATCH company_url: admins only)
    admin.py     /api/admin/users, /api/admin/users/<id>, /api/admin/offers/<uid>  (admins only: roles, offer edits)
    meta.py      GET  /api/meta
    offers.py    /api/offers, /api/offers/uids, /api/offers/<uid>, /api/offers/bulk, /api/seen
    sections.py  /api/sections, /api/sections/<id>, /api/sections/<id>/offers  (named offer sections)
    jobs.py      /api/scrape, /api/scrape/stop, /api/scrape/status, /api/alive
    settings.py  GET/PUT /api/config
    requirements.py  GET /api/requirements.md  (my job requirements for AI agents)
    notify.py    POST /api/notify/test  (email notifications)
    google.py    /api/google/status, /api/google/connect, /api/google/callback, /api/google/connection,
                 /api/google/top-offers  (Gmail and Google Calendar of the user's Google account)
    google_interviews.py  /api/google/interviews, .../scan, .../<id>/accept, .../<id>/dismiss
    market.py    GET  /api/market/skills, /api/market/salaries  (skill gaps, typical pay)
    applications.py  GET /api/applications/stats  (replies, interviews, rejections)
    rules.py     /api/rules/preview, /api/rules/apply, /api/rules/undo
    cv.py        /api/cv/roles, /api/cv/extract, /api/cv/<profile_id>/file
    export.py    GET  /api/export.xlsx
    docs.py      GET  /api/openapi.yaml, /api/docs  (documentation: api/openapi.yaml)
    frontend.py  built React frontend (frontend/dist), unknown paths -> index.html

GET /api/offers, /api/offers/uids and /api/meta are cached in Redis when REDIS_URL is set (caching.py).

Full endpoint description: api/openapi.yaml (Swagger UI at /api/docs).
"""
from __future__ import annotations

from pathlib import Path

from flask import Flask, jsonify

from scraper.settings import config
from scraper.storage import db
from scraper.parsing import models

DEFAULT_FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"


def create_app(*, frontend_dist: Path | None = None) -> Flask:
    """Application factory – called by backend/app.py (start), gunicorn (Docker) and tests."""
    from api import (admin, applications, auth, caching, cv, docs, export, frontend, google, google_interviews, health,
                     jobs, market, meta, notify, offers, requirements, rules, sections, settings)

    app = Flask(__name__, static_folder=None)
    app.json.ensure_ascii = False
    app.config["FRONTEND_DIST"] = Path(frontend_dist or DEFAULT_FRONTEND_DIST)

    models.EXTRA_CITIES = config.load().get("extra_cities") or {}
    db.init()
    auth.init_app(app)
    caching.init_app(app)

    for module in (health, auth, meta, offers, sections, jobs, settings, requirements, notify, google, google_interviews,
                   market, rules, cv, export, applications, admin, docs):
        app.register_blueprint(module.bp, url_prefix="/api")
    app.register_blueprint(frontend.bp)  # last: catches all remaining paths

    @app.errorhandler(404)
    def not_found(_e):
        return jsonify({"error": "no such resource"}), 404

    @app.errorhandler(405)
    def method_not_allowed(_e):
        return jsonify({"error": "method not allowed"}), 405

    return app
