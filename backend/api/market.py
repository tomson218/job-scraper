"""Market view: the skill gap report (skills most demanded by the user's offers vs their CV profiles)."""
from __future__ import annotations

from flask import Blueprint, jsonify, request

from api.common import ALL_ROWS, split_param, cv_profiles, to_int
from api.session import current_user_id
from scraper.storage import db_read
from scraper.insights import market, salary_insights

bp = Blueprint("market", __name__)


@bp.get("/market/skills")
def skill_gaps():
    """?days=N (0 = all) &keyword=<phrase label> &categories=<keys> &cv=<profile id, empty = all profiles>.

    Active offers only; with `categories` only offers in those job categories / subcategories (the role).
    """
    a = request.args
    rows, _ = db_read.query_offers(current_user_id(), status="active", days=max(0, to_int(a.get("days"))),
                              keyword=a.get("keyword", ""), categories=split_param("categories"),
                              limit=ALL_ROWS, offset=0)
    profiles = market.profiles_to_compare(cv_profiles(), a.get("cv", ""))
    return jsonify(market.skill_gaps(rows, profiles))


@bp.get("/market/salaries")
def salaries():
    """Typical monthly pay (PLN) per job category and region."""
    return jsonify({"rows": salary_insights.report(), "min_offers": salary_insights.MIN_OFFERS})
