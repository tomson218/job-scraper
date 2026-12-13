"""Automatic rules: preview (what would happen), apply and undo the last application."""
from flask import Blueprint, jsonify, request

from api.common import current_user_id, user_cfg
from scraper.rules import rules
from scraper.settings import settings_store

bp = Blueprint("rules", __name__)


def is_overridden(key: str, body: dict) -> bool:
    return key in body


def _cfg_with_overrides() -> dict:
    """Saved config + (optionally) unsaved rules from the form – so the preview works before saving."""
    cfg = dict(user_cfg())
    body = request.get_json(silent=True) or {}
    for key in ("rules", "blacklist", "title_groups", "my_voivodeships"):
        if is_overridden(key, body):
            cfg[key] = body[key]
    return cfg


@bp.post("/rules/preview")
def preview():
    """How many offers, and which, each rule would change (saves nothing)."""
    return jsonify(rules.preview(_cfg_with_overrides(), current_user_id()))


@bp.post("/rules/apply")
def apply():
    """Applies the SAVED rules to offers you have not touched (status "new", not starred)."""
    return jsonify(rules.apply(user_cfg(), current_user_id()))


def is_company_name(value: object) -> bool:
    return isinstance(value, str) and bool(value.strip())


@bp.post("/rules/block-company")
def block_company():
    """{"company": "…"} – adds it to the blacklist and hides its untouched offers."""
    company = (request.get_json(silent=True) or {}).get("company")
    if not is_company_name(company):
        return jsonify({"error": "give the company name"}), 400
    user_id = current_user_id()
    cfg = user_cfg()
    name = company.strip()[:200]
    cfg["blacklist"], total = rules.block_company(cfg, name, user_id)
    settings_store.save(user_id, cfg)
    return jsonify({"company": name, "total": total})


@bp.post("/rules/undo")
def undo():
    """Undoes the last rule application (offers changed manually since then stay as they are)."""
    return jsonify(rules.undo_last(current_user_id()))
