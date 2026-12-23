"""Background jobs: fetching offers and checking whether they are still online (one at a time; progress kept in process memory).

Fetching and the online check write the offers every account shares, so only an admin starts or stops them; the
commute is each account's own and anyone can compute it.
"""
from flask import Blueprint, jsonify, request

from api.session import admin_required, current_user_id
from scraper.jobs.runner import RUNNER

bp = Blueprint("jobs", __name__)


@bp.post("/scrape")
@admin_required
def start_scrape():
    only = (request.get_json(silent=True) or {}).get("only")
    started = RUNNER.start(only)
    # "started" last: status() has its own "started" field (timestamp) that would overwrite the result
    return jsonify({**RUNNER.status(), "started": started})


@bp.post("/alive")
@admin_required
def start_alive_check():
    """Check liveness: all "to check" offers or the given uids (e.g. selected ones, max 2000)."""
    uids = [str(u) for u in ((request.get_json(silent=True) or {}).get("uids") or [])][:2000] or None
    started = RUNNER.start_alive(uids)
    return jsonify({**RUNNER.status(), "started": started})


@bp.post("/travel")
def start_travel():
    """Compute the logged-in account's commute from their home: offers without a result or the given uids."""
    uids = [str(u) for u in ((request.get_json(silent=True) or {}).get("uids") or [])][:2000] or None
    started = RUNNER.start_travel(current_user_id(), uids)
    return jsonify({**RUNNER.status(), "started": started})


@bp.post("/scrape/stop")
@admin_required
def stop():
    RUNNER.stop()
    return jsonify({"stopping": True})


@bp.get("/scrape/status")
def status():
    return jsonify(RUNNER.status())
