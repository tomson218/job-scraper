"""Named offer sections (per account): list, create, rename, delete, add / remove offers.

The offer list shows one section with the `section=<id>` filter of GET /api/offers.
"""
from flask import Blueprint, jsonify, request

from api.session import current_user_id
from scraper.storage import db_sections
from scraper.common.predicates import is_list, is_none, is_present

bp = Blueprint("sections", __name__)

NOT_FOUND = ({"error": "no such section"}, 404)


def _body() -> dict:
    return request.get_json(silent=True) or {}


def _uids(body: dict) -> list[str] | None:
    """The `uids` list of the body (None = missing / not a list)."""
    raw = body.get("uids")
    if not is_list(raw):
        return None
    return [str(u) for u in raw if is_present(u)]


@bp.get("/sections")
def list_sections():
    return jsonify({"sections": db_sections.all_of(current_user_id())})


@bp.post("/sections")
def create_section():
    try:
        section = db_sections.create(current_user_id(), _body().get("name"))
    except db_sections.SectionError as e:
        return jsonify({"error": str(e)}), 400
    return jsonify(section), 201


@bp.patch("/sections/<int:section_id>")
def rename_section(section_id: int):
    try:
        section = db_sections.rename(current_user_id(), section_id, _body().get("name"))
    except db_sections.SectionError as e:
        return jsonify({"error": str(e)}), 400
    if is_none(section):
        return jsonify(NOT_FOUND[0]), NOT_FOUND[1]
    return jsonify(section)


@bp.delete("/sections/<int:section_id>")
def delete_section(section_id: int):
    """The section and its list go; the offers keep their status, star and note."""
    if not db_sections.delete(current_user_id(), section_id):
        return jsonify(NOT_FOUND[0]), NOT_FOUND[1]
    return jsonify({"ok": True})


@bp.post("/sections/<int:section_id>/offers")
def add_offers(section_id: int):
    """{"uids": [...]} – also all offers matching the filters (from GET /api/offers/uids)."""
    uids = _uids(_body())
    if is_none(uids):
        return jsonify({"error": "give the offers as uids: [...]"}), 400
    added = db_sections.add(current_user_id(), section_id, uids)
    if is_none(added):
        return jsonify(NOT_FOUND[0]), NOT_FOUND[1]
    return jsonify({"updated": added})


@bp.post("/sections/<int:section_id>/offers/remove")
def remove_offers(section_id: int):
    """{"uids": [...]} – the offers leave this section only."""
    uids = _uids(_body())
    if is_none(uids):
        return jsonify({"error": "give the offers as uids: [...]"}), 400
    removed = db_sections.remove(current_user_id(), section_id, uids)
    if is_none(removed):
        return jsonify(NOT_FOUND[0]), NOT_FOUND[1]
    return jsonify({"updated": removed})
