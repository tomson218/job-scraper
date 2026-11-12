"""Zadania w tle: pobieranie ofert i sprawdzanie aktualności (jedno naraz; postęp w pamięci procesu)."""
from flask import Blueprint, jsonify, request

from scraper.runner import RUNNER

bp = Blueprint("jobs", __name__)


@bp.post("/scrape")
def start_scrape():
    only = (request.get_json(silent=True) or {}).get("only")
    started = RUNNER.start(only)
    # "started" na końcu: status() ma własne pole "started" (znacznik czasu), które nadpisywałoby wynik
    return jsonify({**RUNNER.status(), "started": started})


@bp.post("/alive")
def start_alive_check():
    """Sprawdź aktualność: wszystkich "do sprawdzenia" albo podanych uids (np. zaznaczonych, max 2000)."""
    uids = [str(u) for u in ((request.get_json(silent=True) or {}).get("uids") or [])][:2000] or None
    started = RUNNER.start_alive(uids)
    return jsonify({**RUNNER.status(), "started": started})


@bp.post("/scrape/stop")
def stop():
    RUNNER.stop()
    return jsonify({"stopping": True})


@bp.get("/scrape/status")
def status():
    return jsonify(RUNNER.status())
