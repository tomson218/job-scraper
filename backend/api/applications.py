"""Application statistics, by job board and by CV profile."""
from __future__ import annotations

from flask import Blueprint, jsonify

from api.common import cv_profiles
from scraper import application_stats, db_history
from scraper.sources import ALL

bp = Blueprint("applications", __name__)


def _named(groups: list[dict], names: dict, missing: str) -> list[dict]:
    return [{**g, "name": names.get(g["key"], g["key"] or missing)} for g in groups]


@bp.get("/applications/stats")
def stats():
    report = application_stats.summarize(db_history.all_with_offer())
    sources = {source.key: source.name for source in ALL}
    profiles = {p["id"]: p["name"] for p in cv_profiles()}
    return jsonify({"total": report["total"],
                    "by_source": _named(report["by_source"], sources, "Unknown"),
                    "by_cv": _named(report["by_cv"], profiles, "CV not recorded")})
