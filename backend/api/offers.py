"""Offers: list (paginated), all matching uids, updating one / many offers, "mark as seen"."""
import re
from datetime import datetime

from flask import Blueprint, jsonify, request

from api.common import ALL_ROWS, MAX_PAGE_SIZE, STATUSES, query_offers, to_int
from scraper import db

bp = Blueprint("offers", __name__)


@bp.get("/offers")
def list_offers():
    """Page of offers for the filters from URL parameters (limit/offset) + total number of matches."""
    limit = max(1, min(to_int(request.args.get("limit"), 200), MAX_PAGE_SIZE))
    offset = max(0, to_int(request.args.get("offset")))
    rows, total = query_offers(limit, offset, ranking=True)
    return jsonify({"offers": rows, "total": total})


@bp.get("/offers/uids")
def matching_uids():
    """Ids of ALL offers matching the filters (for "select all matching")."""
    rows, total = query_offers(ALL_ROWS, 0)
    return jsonify({"uids": [r["uid"] for r in rows], "total": total})


@bp.patch("/offers/<uid>")
def patch_offer(uid):
    body = request.get_json(force=True) or {}
    if "status" in body and body["status"] not in STATUSES:
        return jsonify({"error": "zły status"}), 400
    if "applied_cv" in body and not (body["applied_cv"] is None or (isinstance(body["applied_cv"], str)
                                                                    and len(body["applied_cv"]) <= 64)):
        return jsonify({"error": "zły profil CV"}), 400
    if "company_url" in body:
        u = body["company_url"] or ""
        if not isinstance(u, str) or len(u) > 1000 or (u and not re.match(r"https?://", u.strip())):
            return jsonify({"error": "link musi zaczynać się od http:// lub https://"}), 400
        body["company_url"] = u.strip()
    ok = db.update_offer(uid, **{k: body[k] for k in ("status", "starred", "note", "applied_cv", "company_url")
                                 if k in body})
    return jsonify({"ok": ok})


@bp.get("/offers/<uid>/text")
def offer_text(uid):
    """Saved text of the offer page (kept for applied offers, readable after the offer expires)."""
    saved = db.get_page_text(uid)
    if not saved:
        return jsonify({"error": "treść tej oferty nie została jeszcze zapisana"}), 404
    return jsonify(saved)


@bp.post("/offers/<uid>/followup")
def followup(uid):
    """Follow-up after applying: {"action": "reminded" | "declined" | "interview"}.

    reminded  – I sent a reminder: counter restarts + date in the note
    declined  – they turned me down: status "rejected" + "odmowa" in the note
    interview – invited to an interview: status "interview"
    """
    action = (request.get_json(silent=True) or {}).get("action")
    offer = db.get_offer(uid)
    if not offer:
        return jsonify({"error": "nie ma takiej oferty"}), 404
    today = datetime.now().strftime("%d.%m.%Y")
    note = (offer.get("note") or "").rstrip()
    if action == "reminded":
        ok = db.update_offer(uid, followup_at=db.now(), note=f"{note}\n{today}: wysłano przypomnienie".strip())
    elif action == "declined":
        ok = db.update_offer(uid, status="rejected", note=f"{note}\n{today}: odmowa".strip())
    elif action == "interview":
        ok = db.update_offer(uid, status="interview", note=f"{note}\n{today}: zaproszenie na rozmowę".strip())
    else:
        return jsonify({"error": "action: reminded / declined / interview"}), 400
    return jsonify({"ok": ok})


@bp.post("/offers/bulk")
def bulk_update():
    """{"uids": [...], "status": "rejected"}  or  {"uids": [...], "starred": 1}"""
    body = request.get_json(force=True) or {}
    fields = {}
    if "status" in body:
        if body["status"] not in STATUSES:
            return jsonify({"error": "zły status"}), 400
        fields["status"] = body["status"]
    if "starred" in body:
        fields["starred"] = 1 if body["starred"] else 0
    if not fields:
        return jsonify({"error": "podaj status albo starred"}), 400
    uids = [str(u) for u in body.get("uids", []) if u][:ALL_ROWS]  # also "all matching the filters"
    return jsonify({"updated": db.update_many(uids, **fields)})


@bp.post("/seen")
def mark_seen():
    """Everything currently in the database stops being "new" (the Nowe tab)."""
    db.set_meta("last_seen_at", db.now())
    return jsonify({"last_seen_at": db.get_meta("last_seen_at")})
