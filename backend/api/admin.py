"""Admins only: the accounts and their roles, corrections of the shared offers."""
from __future__ import annotations

from flask import Blueprint, jsonify, request

from api.session import admin_required, current_user_id
from scraper.accounts import users
from scraper.offers import offer_edit
from scraper.storage import db, db_catalog
from scraper.common.predicates import is_none

bp = Blueprint("admin", __name__)


@bp.get("/admin/users")
@admin_required
def list_users():
    return jsonify({"users": users.all_accounts()})


@bp.patch("/admin/users/<int:user_id>")
@admin_required
def change_role(user_id: int):
    """{"role": "admin" | "user"} – the last admin cannot become a plain user."""
    body = request.get_json(silent=True) or {}
    try:
        account = users.set_role(user_id, body.get("role"))
    except users.RoleError as e:
        return jsonify({"error": str(e)}), 400
    if is_none(account):
        return jsonify({"error": "no such account"}), 404
    return jsonify(account)


@bp.patch("/admin/offers/<uid>")
@admin_required
def edit_offer(uid: str):
    """Corrects the shared fields of an offer (title, company, salary...); a new fetch keeps the corrections."""
    current = db.get_offer(current_user_id(), uid)
    if is_none(current):
        return jsonify({"error": "no such offer"}), 404
    try:
        columns = offer_edit.columns(current, offer_edit.validate(request.get_json(silent=True) or {}))
    except offer_edit.EditError as e:
        return jsonify({"error": str(e)}), 400
    db_catalog.edit(uid, columns)
    return jsonify({"ok": True, "changed": columns})
