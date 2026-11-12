"""Oferty: lista (stronicowana), wszystkie pasujące uid, zmiana jednej / wielu ofert, „oznacz jako przejrzane”."""
from flask import Blueprint, jsonify, request

from api.common import ALL_ROWS, MAX_PAGE_SIZE, STATUSES, query_offers, to_int
from scraper import db

bp = Blueprint("offers", __name__)


@bp.get("/offers")
def list_offers():
    """Strona ofert dla filtrów z parametrów URL (limit/offset) + łączna liczba pasujących."""
    limit = max(1, min(to_int(request.args.get("limit"), 200), MAX_PAGE_SIZE))
    offset = max(0, to_int(request.args.get("offset")))
    rows, total = query_offers(limit, offset, ranking=True)
    return jsonify({"offers": rows, "total": total})


@bp.get("/offers/uids")
def matching_uids():
    """Identyfikatory WSZYSTKICH ofert pasujących do filtrów (do „zaznacz wszystkie pasujące”)."""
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
    ok = db.update_offer(uid, **{k: body[k] for k in ("status", "starred", "note", "applied_cv") if k in body})
    return jsonify({"ok": ok})


@bp.post("/offers/bulk")
def bulk_update():
    """{"uids": [...], "status": "rejected"}  albo  {"uids": [...], "starred": 1}"""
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
    uids = [str(u) for u in body.get("uids", []) if u][:ALL_ROWS]  # także „wszystkie pasujące do filtrów”
    return jsonify({"updated": db.update_many(uids, **fields)})


@bp.post("/seen")
def mark_seen():
    """Wszystko, co jest teraz w bazie, przestaje być „nowe” (zakładka Nowe)."""
    db.set_meta("last_seen_at", db.now())
    return jsonify({"last_seen_at": db.get_meta("last_seen_at")})
