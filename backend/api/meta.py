"""GET /api/meta – filter dictionaries, CV profiles, database stats, recent runs."""
from flask import Blueprint, jsonify

from api.caching import cached_read
from api.common import followup_days
from api.session import current_user_id, user_cfg
from scraper.cv import cv_files, fit
from scraper.storage import db, db_read
from scraper.offers import skill_filter
from scraper.parsing import employment, regions, skills
from scraper.offers import job_categories
from scraper.rules import rules
from scraper.settings import search_phrases
from scraper.settings.config import keyword_label
from scraper.parsing.detect import CONTRACT_LABELS
from scraper.sources import ALL

bp = Blueprint("meta", __name__)


def _sources(cfg: dict) -> list[dict]:
    return [{"key": c.key, "name": cfg["sources"].get(c.key, {}).get("name", c.name),
             "enabled": cfg["sources"].get(c.key, {}).get("enabled", True)} for c in ALL]


def _profiles_with_files(user_id: int, profiles: list[dict]) -> list[dict]:
    return [{"id": p["id"], "name": p["name"], "file": cv_files.info(user_id, p["id"])} for p in profiles]


def _home_name(cfg: dict) -> str:
    return (cfg.get("home") or {}).get("name") or "Jędrzejów"


@bp.get("/meta")
@cached_read
def meta():
    cfg = user_cfg()
    user_id = current_user_id()
    profiles = fit.normalize_profiles(cfg.get("cv_profiles"))
    return jsonify({
        "sources": _sources(cfg),
        "keywords": [keyword_label(k) for k in search_phrases.phrases(cfg)],
        "skill_names": sorted(skills.SKILLS, key=str.lower),
        "voivodeships": list(regions.VOIVODESHIPS.items()),      # list of pairs – keeps the order
        "my_voivodeships": cfg.get("my_voivodeships", []),
        "contracts": list(CONTRACT_LABELS.items()),
        "employment_types": list(employment.LABELS.items()),
        "cv_profiles": _profiles_with_files(user_id, profiles),
        "skill_options": skill_filter.unique_names([s for p in profiles for s in p["skills"]]),
        "stats": {**db_read.stats(user_id), "followup": db_read.followup_count(user_id, followup_days(cfg))},
        "categories": job_categories.tree_with_counts(user_id),
        "followup_days": followup_days(cfg),
        "home": _home_name(cfg),
        "last_rules": rules.last_batch(user_id),
        "last_seen_at": db.last_seen_at(user_id),
        "runs": db.last_runs(5),
    })
