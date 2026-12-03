"""GET /api/meta – filter dictionaries, CV profiles, database stats, recent runs."""
from flask import Blueprint, jsonify

from api.common import followup_days
from scraper import config, cv_files, db, fit, geo, rules
from scraper.config import keyword_label
from scraper.models import CONTRACT_LABELS
from scraper.sources import ALL

bp = Blueprint("meta", __name__)


@bp.get("/meta")
def meta():
    cfg = config.load()
    return jsonify({
        "sources": [{"key": c.key, "name": cfg["sources"].get(c.key, {}).get("name", c.name),
                     "enabled": cfg["sources"].get(c.key, {}).get("enabled", True)} for c in ALL],
        "keywords": [keyword_label(k) for k in cfg.get("keywords", [])],
        "voivodeships": list(geo.VOIVODESHIPS.items()),      # list of pairs – keeps the order
        "my_voivodeships": cfg.get("my_voivodeships", []),
        "contracts": list(CONTRACT_LABELS.items()),
        "cv_profiles": [{"id": p["id"], "name": p["name"], "file": cv_files.info(p["id"])}
                        for p in fit.normalize_profiles(cfg.get("cv_profiles"))],
        "stats": {**db.stats(), "followup": db.followup_count(followup_days(cfg))},
        "title_groups": rules.group_counts(cfg),
        "followup_days": followup_days(cfg),
        "home": (cfg.get("home") or {}).get("name") or "Jędrzejów",
        "last_rules": rules.last_batch(),
        "last_seen_at": db.get_meta("last_seen_at", ""),
        "runs": db.last_runs(5),
    })
