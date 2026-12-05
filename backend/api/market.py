"""Market view: the skill gap report (skills most demanded by the user's offers vs their CV profiles)."""
from __future__ import annotations

from flask import Blueprint, jsonify, request

from api.common import ALL_ROWS, cv_profiles, to_int
from scraper import config, db, market, rules, salary_insights

bp = Blueprint("market", __name__)


@bp.get("/market/skills")
def skill_gaps():
    """?days=N (0 = all) &keyword=<phrase label> &cv=<profile id, empty = all profiles> – active offers only."""
    a = request.args
    rows, _ = db.query_offers(status="active", days=max(0, to_int(a.get("days"))), keyword=a.get("keyword", ""),
                              limit=ALL_ROWS, offset=0)
    profiles = market.profiles_to_compare(cv_profiles(), a.get("cv", ""))
    return jsonify(market.skill_gaps(rows, profiles))


@bp.get("/market/salaries")
def salaries():
    """Typical monthly pay (PLN) per job title group and region."""
    groups = rules.normalize_groups(config.load().get("title_groups"))
    return jsonify({"rows": salary_insights.report(groups), "groups": len(groups),
                    "min_offers": salary_insights.MIN_OFFERS})
