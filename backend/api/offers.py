"""Offers: list (paginated), all matching uids, updating one / many offers, "mark as seen"."""
import re
from datetime import datetime

from flask import Blueprint, Response, jsonify, request

from api.common import (ADMIN_ONLY, ALL_ROWS, MAX_PAGE_SIZE, STATUSES, current_user_id, is_current_admin,
                        query_offers, to_int)
from api.caching import cached_read
from scraper.storage import db, db_history
from scraper.offers import ics
from scraper.common.predicates import is_none, is_present, is_string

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


def is_sent(key: str, body: dict) -> bool:
    return key in body


def has_status(body: dict) -> bool:
    return "status" in body


def has_starred(body: dict) -> bool:
    return "starred" in body


def has_applied_cv(body: dict) -> bool:
    return "applied_cv" in body


def has_company_url(body: dict) -> bool:
    return "company_url" in body


def has_interview_at(body: dict) -> bool:
    return "interview_at" in body


def is_date_time(value: object) -> bool:
    return is_string(value) and is_present(ics.parse(value))


def is_known_status(status: object) -> bool:
    return status in STATUSES


def is_profile_id(value: object) -> bool:
    return isinstance(value, str) and len(value) <= 64


def is_too_long_url(url: str) -> bool:
    return len(url) > 1000


def is_web_link(url: str) -> bool:
    return re.match(r"https?://", url.strip()) is not None


@bp.patch("/offers/<uid>")
def patch_offer(uid):
    body = request.get_json(force=True) or {}
    if has_status(body) and not is_known_status(body["status"]):
        return jsonify({"error": "invalid status"}), 400
    if has_applied_cv(body) and not (is_none(body["applied_cv"]) or is_profile_id(body["applied_cv"])):
        return jsonify({"error": "invalid CV profile"}), 400
    if has_interview_at(body) and not (is_none(body["interview_at"]) or is_date_time(body["interview_at"])):
        return jsonify({"error": "the interview date must look like 2026-12-31T14:30"}), 400
    if has_company_url(body) and not is_current_admin():  # shared by every account
        return jsonify({"error": ADMIN_ONLY}), 403
    if has_company_url(body):
        u = body["company_url"] or ""
        if not is_string(u) or is_too_long_url(u) or (is_present(u) and not is_web_link(u)):
            return jsonify({"error": "the link must start with http:// or https://"}), 400
        body["company_url"] = u.strip()
    ok = db.update_offer(current_user_id(), uid, **{k: body[k] for k in ("status", "starred", "note", "applied_cv", "company_url",
                                                     "interview_at")
                                 if is_sent(k, body)})
    return jsonify({"ok": ok})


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
    saved = db.get_page_text(uid)
    if not is_present(saved):
        return jsonify({"error": "the text of this offer has not been saved yet"}), 404
    return jsonify(saved)


def is_reply(action: object) -> bool:
    return action == "replied"


def is_reminder(action: object) -> bool:
    return action == "reminded"


def is_decline(action: object) -> bool:
    return action == "declined"


def is_interview(action: object) -> bool:
    return action == "interview"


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
    today = datetime.now().strftime("%d.%m.%Y")
    note = (offer.get("note") or "").rstrip()
    if is_reminder(action):
        ok = db.update_offer(user_id, uid, followup_at=db.now(), note=f"{note}\n{today}: reminder sent".strip())
        db_history.add(user_id, uid, "reminded")
    elif is_reply(action):
        ok = db.update_offer(user_id, uid, followup_at=db.now(), note=f"{note}\n{today}: the company replied".strip())
        db_history.add(user_id, uid, "replied")
    elif is_decline(action):
        ok = db.update_offer(user_id, uid, status="rejected", note=f"{note}\n{today}: declined".strip())
    elif is_interview(action):
        ok = db.update_offer(user_id, uid, status="interview", note=f"{note}\n{today}: invited to an interview".strip())
    else:
        return jsonify({"error": "action: reminded / replied / declined / interview"}), 400
    return jsonify({"ok": ok})


def is_note_request(body: dict) -> bool:
    return "note_append" in body


def is_filled(text: str) -> bool:
    return bool(text.strip())


@bp.post("/offers/bulk")
def bulk_update():
    """{"uids": [...], "status": "rejected"}, {"uids": [...], "starred": 1} or {"uids": [...], "note_append": "…"}

    note_append adds a line to the notes (never overwrites them) and cannot be mixed with status / starred.
    """
    body = request.get_json(force=True) or {}
    uids = [str(u) for u in body.get("uids", []) if is_present(u)][:ALL_ROWS]  # also "all matching the filters"
    if is_note_request(body):
        text = body["note_append"]
        if not is_string(text) or not is_filled(text):
            return jsonify({"error": "give the note text"}), 400
        return jsonify({"updated": db.append_note(current_user_id(), uids, text)})
    fields = {}
    if has_status(body):
        if not is_known_status(body["status"]):
            return jsonify({"error": "invalid status"}), 400
        fields["status"] = body["status"]
    if has_starred(body):
        fields["starred"] = 1 if is_present(body["starred"]) else 0
    if not is_present(fields):
        return jsonify({"error": "give status, starred or note_append"}), 400
    return jsonify({"updated": db.update_many(current_user_id(), uids, **fields)})


@bp.post("/seen")
def mark_seen():
    """Everything currently in the database stops being "new" (the Nowe tab)."""
    return jsonify({"last_seen_at": db.mark_seen(current_user_id())})
