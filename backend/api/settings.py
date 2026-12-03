"""Settings (config.json): read and write with validation."""
from flask import Blueprint, jsonify, request

from api.common import to_int
from scraper import config, cv_files, fit, geo, notify, requirements, rules

bp = Blueprint("settings", __name__)


def config_with_files(cfg: dict) -> dict:
    """Adds uploaded-file info to CV profiles (it is not stored in config.json)."""
    out = dict(cfg)
    out["rules"] = rules.normalize_rules(cfg.get("rules"))
    out["blacklist"] = rules.normalize_blacklist(cfg.get("blacklist"))
    out["title_groups"] = rules.normalize_groups(cfg.get("title_groups"))
    out["requirements"] = requirements.normalize(cfg.get("requirements"))
    out["notify"] = notify.public(cfg.get("notify"))  # never the SMTP password
    out["cv_profiles"] = [{**p, "file": cv_files.info(p["id"])} for p in fit.normalize_profiles(cfg.get("cv_profiles"))]
    return out


def normalize_home(new: dict, old: dict) -> dict:
    """Home (commute origin): name + optional coordinates. A new name without coordinates = geocode again."""
    name = str(new.get("name") or "").strip()[:120] or "Jędrzejów"
    lat, lon = new.get("lat"), new.get("lon")
    if lat in (None, "") or lon in (None, ""):
        same = name == old.get("name")
        return {"name": name, **({"lat": old.get("lat"), "lon": old.get("lon")} if same and old.get("lat") else {})}
    try:
        return {"name": name, "lat": max(-90.0, min(90.0, float(lat))), "lon": max(-180.0, min(180.0, float(lon)))}
    except (TypeError, ValueError):
        return {"name": name}


@bp.get("/config")
def get_config():
    return jsonify(config_with_files(config.load()))


@bp.put("/config")
def put_config():
    """Saves only known fields (unknown ones are ignored); job board names cannot be changed via the API."""
    new = request.get_json(force=True) or {}
    cfg = config.load()
    for key in ("keywords", "exclude_keywords"):
        if isinstance(new.get(key), list):
            cfg[key] = [str(x).strip() for x in new[key] if str(x).strip()]
    for key, typ in (("max_pages", int), ("headless", bool), ("location", str)):
        if key in new:
            cfg[key] = typ(new[key])
    if isinstance(new.get("cv_profiles"), list):
        cfg["cv_profiles"] = fit.normalize_profiles(new["cv_profiles"])
    if isinstance(new.get("my_voivodeships"), list):
        cfg["my_voivodeships"] = [v for v in new["my_voivodeships"] if v in geo.VOIVODESHIPS]
    if isinstance(new.get("alive_check"), dict):
        ac = cfg.setdefault("alive_check", {})
        if "after_scrape" in new["alive_check"]:
            ac["after_scrape"] = bool(new["alive_check"]["after_scrape"])
        if "hours" in new["alive_check"]:
            ac["hours"] = max(1, to_int(new["alive_check"]["hours"], 24))
    if "rules" in new:
        cfg["rules"] = rules.normalize_rules(new["rules"])
    if "blacklist" in new:
        cfg["blacklist"] = rules.normalize_blacklist(new["blacklist"])
    if "title_groups" in new:
        cfg["title_groups"] = rules.normalize_groups(new["title_groups"])
    if "rules_auto" in new:
        cfg["rules_auto"] = bool(new["rules_auto"])
    if isinstance(new.get("home"), dict):
        cfg["home"] = normalize_home(new["home"], cfg.get("home") or {})
    if isinstance(new.get("travel"), dict) and "after_scrape" in new["travel"]:
        cfg.setdefault("travel", {})["after_scrape"] = bool(new["travel"]["after_scrape"])
    if "followup_days" in new:
        cfg["followup_days"] = min(365, max(1, to_int(new["followup_days"], 14)))
    for k, v in (new.get("sources") or {}).items():
        if k in cfg["sources"] and isinstance(v, dict):
            cfg["sources"][k].update({kk: vv for kk, vv in v.items() if kk in ("enabled", "list_urls", "link_pattern")})
    if "requirements" in new:
        cfg["requirements"] = requirements.normalize(new["requirements"])
    if isinstance(new.get("notify"), dict):
        cfg["notify"] = notify.normalize(new["notify"], cfg.get("notify"))
    config.save(cfg)
    if "requirements" in new:  # the Markdown copy that AI agents read (data/requirements.md)
        requirements.write_markdown(cfg["requirements"], config.DATA_DIR)
    if isinstance(new.get("cv_profiles"), list):  # files of deleted profiles
        cv_files.cleanup({p["id"] for p in cfg["cv_profiles"]})
    return jsonify(config_with_files(cfg))
