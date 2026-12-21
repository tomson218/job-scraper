"""Interview suggestions from Gmail: reading the inbox now, the list, accepting (with a corrected date) or dismissing."""
from __future__ import annotations

from flask import Blueprint, jsonify, request

from api.offer_patch import is_optional_date_time
from api.session import current_user_id, user_cfg
from scraper.common.predicates import is_none, is_present
from scraper.google import google_settings, invite_scan
from scraper.google.api_client import GoogleApi
from scraper.google.google_jobs import accept_suggestion
from scraper.google.oauth import GoogleError
from scraper.storage import db_suggestions

bp = Blueprint("google_interviews", __name__)

NO_SUGGESTION = "no such suggestion waiting for a decision"
BAD_DATE = "the interview date must look like 2026-12-31T14:30"


@bp.post("/google/interviews/scan")
def scan():
    """Reads recent interview invitations in Gmail now (the same as after a fetch)."""
    settings = google_settings.normalize(user_cfg().get("google"))
    try:
        result = invite_scan.scan(GoogleApi(current_user_id()), settings["scan_days"], settings["time_zone"],
                                  lambda _line: None)
    except GoogleError as e:
        return jsonify({"error": str(e)}), 400
    return jsonify(result)


@bp.get("/google/interviews")
def suggestions():
    return jsonify({"suggestions": db_suggestions.pending(current_user_id())})


def is_full_date_time(value: object) -> bool:
    return is_present(value) and is_optional_date_time(value)


@bp.post("/google/interviews/<int:suggestion_id>/accept")
def accept(suggestion_id: int):
    """{"interview_at": "2026-12-31T14:30"} – the date the user confirmed or corrected."""
    interview_at = (request.get_json(silent=True) or {}).get("interview_at")
    if not is_full_date_time(interview_at):
        return jsonify({"error": BAD_DATE}), 400
    user_id = current_user_id()
    suggestion = db_suggestions.get_pending(user_id, suggestion_id)
    if is_none(suggestion):
        return jsonify({"error": NO_SUGGESTION}), 404
    synced = accept_suggestion(user_cfg(), user_id, suggestion, interview_at)
    return jsonify({"ok": True, **(synced or {})})


@bp.post("/google/interviews/<int:suggestion_id>/dismiss")
def dismiss(suggestion_id: int):
    if not db_suggestions.decide(current_user_id(), suggestion_id, db_suggestions.DISMISSED):
        return jsonify({"error": NO_SUGGESTION}), 404
    return jsonify({"ok": True})
