"""Market view: the skill gap report (skills most demanded by the user's offers vs their CV profiles)."""
from __future__ import annotations

from flask import Blueprint, jsonify, request

from api.common import ALL_ROWS, current_user_id, cv_profiles, group_patterns, to_int, user_cfg
from scraper.storage import db
from scraper.insights import market, salary_insights
from scraper.rules import rules

bp = Blueprint("market", __name__)


@bp.get("/market/skills")
def skill_gaps():
    """?days=N (0 = all) &keyword=<phrase label> &group=<job group> &cv=<profile id, empty = all profiles>.

    Active offers only; with `group` only offers whose title belongs to that job group (the role).
    """
    a = request.args
    rows, _ = db.query_offers(current_user_id(), status="active", days=max(0, to_int(a.get("days"))),
                              keyword=a.get("keyword", ""), group=group_patterns(a.get("group"), user_cfg()),
                              limit=ALL_ROWS, offset=0)
    profiles = market.profiles_to_compare(cv_profiles(), a.get("cv", ""))
    return jsonify(market.skill_gaps(rows, profiles))


@bp.get("/market/salaries")
def salaries():
    """Typical monthly pay (PLN) per job title group and region."""
    groups = rules.normalize_groups(user_cfg().get("title_groups"))
    return jsonify({"rows": salary_insights.report(groups), "groups": len(groups),
                    "min_offers": salary_insights.MIN_OFFERS})
