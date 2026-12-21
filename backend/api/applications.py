"""Application statistics, by job board and by CV profile."""
from __future__ import annotations

from flask import Blueprint, jsonify, request

from api.common import cv_profiles, to_int
from api.session import current_user_id, user_cfg
from scraper.insights import application_stats, pace
from scraper.storage import db_history
from scraper.sources import ALL

bp = Blueprint("applications", __name__)


def _named(groups: list[dict], names: dict, missing: str) -> list[dict]:
    return [{**g, "name": names.get(g["key"], g["key"] or missing)} for g in groups]


#: most buckets one report can ask for
MAX_BUCKETS = 60


@bp.get("/applications/pace")
def pace_report():
    """?period=day|week|month &count=N buckets (default 14) – what came in and what was done, and today's goal."""
    period = request.args.get("period", "day")
    if not pace.is_period(period):
        return jsonify({"error": "period must be day, week or month"}), 400
    count = min(MAX_BUCKETS, max(1, to_int(request.args.get("count"), 14)))
    return jsonify(pace.report(current_user_id(), user_cfg(), period, count))


@bp.get("/applications/stats")
def stats():
    report = application_stats.summarize(db_history.all_with_offer(current_user_id()))
    sources = {source.key: source.name for source in ALL}
    profiles = {p["id"]: p["name"] for p in cv_profiles()}
    return jsonify({"total": report["total"],
                    "by_source": _named(report["by_source"], sources, "Unknown"),
                    "by_cv": _named(report["by_cv"], profiles, "CV not recorded")})
