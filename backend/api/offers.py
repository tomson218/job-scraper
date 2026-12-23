"""Offers: list (paginated), all matching uids, updating one / many offers, "mark as seen"."""
from datetime import datetime

from flask import Blueprint, Response, jsonify, request

from api.common import ALL_ROWS, MAX_PAGE_SIZE, to_int
from api.offer_page import query_offers
from api.session import current_user_id, user_cfg
from api.caching import cached_read
from api.offer_patch import has_interview_at, has_starred, has_status, is_known_status, patch_fields, patch_problem
from scraper.storage import db, db_checks, db_history, db_state
from scraper.offers import ics
from scraper.google import google_jobs
from scraper.common.predicates import is_present, is_string

bp = Blueprint("offers", __name__)


@bp.get("/offers")
@cached_read
def list_offers():
    """Page of offers for the filters from URL parameters (limit/offset) + total number of matches."""
    limit = max(1, min(to_int(request.args.get("limit"), 200), MAX_PAGE_SIZE))
    offset = max(0, to_int(request.args.get("offset")))
    rows, total = query_offers(limit, offset, ranking=True)
    return jsonify({"offers": rows, "total": total})


@bp.get("/offers/uids")
@cached_read
def matching_uids():
    """Ids of ALL offers matching the filters (for "select all matching")."""
    rows, total = query_offers(ALL_ROWS, 0)
    return jsonify({"uids": [r["uid"] for r in rows], "total": total})


@bp.patch("/offers/<uid>")
def patch_offer(uid):
    body = request.get_json(force=True) or {}
    problem = patch_problem(body)
    if is_present(problem):
        message, status = problem
        return jsonify({"error": message}), status
    user_id = current_user_id()
    ok = db_state.update_offer(user_id, uid, **patch_fields(body))
    return jsonify({"ok": ok, **_calendar_sync(user_id, uid, body, ok)})


def is_interview_changed(body: dict, ok: bool) -> bool:
    return ok and has_interview_at(body)


def _calendar_sync(user_id: int, uid: str, body: dict, ok: bool) -> dict:
    """A changed interview date goes to Google Calendar when the user turned that on ({"calendar"} or {"calendar_error"})."""
    if not is_interview_changed(body, ok):
        return {}
    return google_jobs.sync_interview(user_cfg(), user_id, uid) or {}


@bp.get("/offers/<uid>/interview.ics")
def interview_calendar(uid):
    """The saved interview as a calendar file."""
    offer = db.get_offer(current_user_id(), uid)
    start = ics.parse((offer or {}).get("interview_at") or "")
    if not is_present(start):
        return jsonify({"error": "this offer has no interview date"}), 404
    return Response(ics.interview_event(offer, start), mimetype="text/calendar",
                    headers={"Content-Disposition": "attachment; filename=interview.ics"})


@bp.get("/offers/<uid>/history")
def offer_history(uid):
    """Application timeline, oldest first."""
    if not is_present(db.get_offer(current_user_id(), uid)):
        return jsonify({"error": "no such offer"}), 404
    return jsonify({"events": db_history.of_offer(current_user_id(), uid)})


@bp.get("/offers/<uid>/text")
def offer_text(uid):
    """Saved text of the offer page (kept for applied offers, readable after the offer expires)."""
    saved = db_checks.get_page_text(uid)
    if not is_present(saved):
        return jsonify({"error": "the text of this offer has not been saved yet"}), 404
    return jsonify(saved)


def is_reply(action: object) -> bool:
    return action == "replied"


def is_reminder(action: object) -> bool:
    return action == "reminded"


def is_decline(action: object) -> bool:
    return action == "declined"


#: follow-up action -> the line added to the note
_FOLLOWUP_NOTES = {"reminded": "reminder sent", "replied": "the company replied", "declined": "declined",
                   "interview": "invited to an interview"}
#: actions that also go to the application timeline
_FOLLOWUP_EVENTS = ("reminded", "replied")


def is_followup_action(action: object) -> bool:
    return is_string(action) and action in _FOLLOWUP_NOTES


def _followup_fields(action: str) -> dict:
    """reminded / replied restart the counter; declined / interview change the status."""
    if is_reminder(action) or is_reply(action):
        return {"followup_at": db.now()}
    return {"status": "rejected" if is_decline(action) else "interview"}


@bp.post("/offers/<uid>/followup")
def followup(uid):
    """Follow-up after applying: {"action": "reminded" | "replied" | "declined" | "interview"}.

    reminded  – I sent a reminder: counter restarts + date in the note
    replied   – they answered, no decision yet: counter restarts + "the company replied" in the note
    declined  – they turned me down: status "rejected" + "declined" in the note
    interview – invited to an interview: status "interview"
    """
    action = (request.get_json(silent=True) or {}).get("action")
    user_id = current_user_id()
    offer = db.get_offer(user_id, uid)
    if not is_present(offer):
        return jsonify({"error": "no such offer"}), 404
    if not is_followup_action(action):
        return jsonify({"error": "action: reminded / replied / declined / interview"}), 400
    today = datetime.now().strftime("%d.%m.%Y")
    note = f"{(offer.get('note') or '').rstrip()}\n{today}: {_FOLLOWUP_NOTES[action]}".strip()
    ok = db_state.update_offer(user_id, uid, **_followup_fields(action), note=note)
    if action in _FOLLOWUP_EVENTS:
        db_history.add(user_id, uid, action)
    return jsonify({"ok": ok})


def is_note_request(body: dict) -> bool:
    return "note_append" in body


def is_filled(text: str) -> bool:
    return bool(text.strip())


def _selected_uids(body: dict) -> list[str]:
    return [str(u) for u in body.get("uids", []) if is_present(u)][:ALL_ROWS]  # also "all matching the filters"


def is_note_text(text: object) -> bool:
    return is_string(text) and is_filled(text)


def _append_note(body: dict, uids: list[str]):
    text = body["note_append"]
    if not is_note_text(text):
        return jsonify({"error": "give the note text"}), 400
    return jsonify({"updated": db_state.append_note(current_user_id(), uids, text)})


def _bulk_fields(body: dict) -> dict:
    fields = {"status": body["status"]} if has_status(body) else {}
    if has_starred(body):
        fields["starred"] = 1 if is_present(body["starred"]) else 0
    return fields


@bp.post("/offers/bulk")
def bulk_update():
    """{"uids": [...], "status": "rejected"}, {"uids": [...], "starred": 1} or {"uids": [...], "note_append": "…"}

    note_append adds a line to the notes (never overwrites them) and cannot be mixed with status / starred.
    """
    body = request.get_json(force=True) or {}
    uids = _selected_uids(body)
    if is_note_request(body):
        return _append_note(body, uids)
    if has_status(body) and not is_known_status(body["status"]):
        return jsonify({"error": "invalid status"}), 400
    fields = _bulk_fields(body)
    if not is_present(fields):
        return jsonify({"error": "give status, starred or note_append"}), 400
    return jsonify({"updated": db_state.update_many(current_user_id(), uids, **fields)})


@bp.post("/seen")
def mark_seen():
    """Everything currently in the database stops being "new" (the Nowe tab)."""
    return jsonify({"last_seen_at": db.mark_seen(current_user_id())})
