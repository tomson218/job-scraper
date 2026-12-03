"""Market view: the skill gap report (skills most demanded by the user's offers vs their CV profiles)."""
from __future__ import annotations

from flask import Blueprint, jsonify, request

from api.common import ALL_ROWS, cv_profiles, to_int
from scraper import db, market

bp = Blueprint("market", __name__)


@bp.get("/market/skills")
def skill_gaps():
    """?days=N (0 = all) &keyword=<phrase label> &cv=<profile id, empty = all profiles> – active offers only."""
    a = request.args
    rows, _ = db.query_offers(status="active", days=max(0, to_int(a.get("days"))), keyword=a.get("keyword", ""),
                              limit=ALL_ROWS, offset=0)
    profiles = market.profiles_to_compare(cv_profiles(), a.get("cv", ""))
    return jsonify(market.skill_gaps(rows, profiles))
