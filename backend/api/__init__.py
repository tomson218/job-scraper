"""HTTP API panelu (Flask). Każda encja ma własny moduł (Blueprint):

    health.py    GET  /api/health
    meta.py      GET  /api/meta
    offers.py    /api/offers, /api/offers/uids, /api/offers/<uid>, /api/offers/bulk, /api/seen
    jobs.py      /api/scrape, /api/scrape/stop, /api/scrape/status, /api/alive
    settings.py  GET/PUT /api/config
    cv.py        /api/cv/extract, /api/cv/<profile_id>/file
    export.py    GET  /api/export.xlsx
    docs.py      GET  /api/openapi.yaml, /api/docs  (dokumentacja: api/openapi.yaml)
    frontend.py  zbudowany frontend React (frontend/dist), nieznane ścieżki -> index.html

Pełny opis endpointów: api/openapi.yaml (Swagger UI pod /api/docs).
"""
from __future__ import annotations

from pathlib import Path

from flask import Flask, jsonify

from scraper import config, db, models

DEFAULT_FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"


def create_app(*, frontend_dist: Path | None = None) -> Flask:
    """Fabryka aplikacji – wołana przez backend/app.py (start), gunicorn (Docker) i testy."""
    from api import cv, docs, export, frontend, health, jobs, meta, offers, settings

    app = Flask(__name__, static_folder=None)
    app.json.ensure_ascii = False
    app.config["FRONTEND_DIST"] = Path(frontend_dist or DEFAULT_FRONTEND_DIST)

    models.EXTRA_CITIES = config.load().get("extra_cities") or {}
    db.init()

    for module in (health, meta, offers, jobs, settings, cv, export, docs):
        app.register_blueprint(module.bp, url_prefix="/api")
    app.register_blueprint(frontend.bp)  # na końcu: łapie wszystkie pozostałe ścieżki

    @app.errorhandler(404)
    def not_found(_e):
        return jsonify({"error": "nie ma takiego zasobu"}), 404

    @app.errorhandler(405)
    def method_not_allowed(_e):
        return jsonify({"error": "niedozwolona metoda"}), 405

    return app
