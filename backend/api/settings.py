"""Settings (per account, in user_settings): read and write with validation."""
from flask import Blueprint, jsonify, request

from api.common import current_user_id, to_int, user_cfg
from scraper.settings import config, settings_store
from scraper.cv import cv_details, cv_files, fit
from scraper.storage import db
from scraper.parsing import geo
from scraper.jobs import notify
from scraper.insights import pace
from scraper.offers import requirements, views
from scraper.rules import rules
from scraper.common.predicates import is_dict, is_list, is_present

bp = Blueprint("settings", __name__)


def config_with_files(cfg: dict) -> dict:
    """Adds uploaded-file info to CV profiles (it is not stored with the settings)."""
    out = dict(cfg)
    out["rules"] = rules.normalize_rules(cfg.get("rules"))
    out["blacklist"] = rules.normalize_blacklist(cfg.get("blacklist"))
    out["title_groups"] = rules.normalize_groups(cfg.get("title_groups"))
    out["requirements"] = requirements.normalize(cfg.get("requirements"))
    out["saved_views"] = views.normalize(cfg.get("saved_views"))
    out["notify"] = notify.public(cfg.get("notify"))  # never the SMTP password
    out["cv_profiles"] = [{**p, "file": cv_files.info(current_user_id(), p["id"])} for p in fit.normalize_profiles(cfg.get("cv_profiles"))]
    out["cv_details"] = cv_details.normalize(cfg.get("cv_details"))
    return out


#: languages of the panel (the frontend translates; the API stays in English)
UI_LANGUAGES = ("en", "pl")


def is_known_ui_language(value: object) -> bool:
    return value in UI_LANGUAGES


def is_blank_coordinate(value: object) -> bool:
    return value in (None, "")


def is_same_name(name: str, old: dict) -> bool:
    return name == old.get("name")


def is_sent(key: str, body: dict) -> bool:
    return key in body


def is_known_voivodeship(value: object) -> bool:
    return value in geo.VOIVODESHIPS


def is_known_source(name: str, cfg: dict) -> bool:
    return name in cfg["sources"]


def is_editable_source_field(field: str) -> bool:
    return field in ("enabled", "list_urls", "link_pattern")


def normalize_home(new: dict, old: dict) -> dict:
    """Home (commute origin): name + optional coordinates. A new name without coordinates = geocode again."""
    name = str(new.get("name") or "").strip()[:120] or "Jędrzejów"
    lat, lon = new.get("lat"), new.get("lon")
    if is_blank_coordinate(lat) or is_blank_coordinate(lon):
        same = is_same_name(name, old)
        kept = {"lat": old.get("lat"), "lon": old.get("lon")}
        return {"name": name, **(kept if same and is_present(old.get("lat")) else {})}
    try:
        return {"name": name, "lat": max(-90.0, min(90.0, float(lat))), "lon": max(-180.0, min(180.0, float(lon)))}
    except (TypeError, ValueError):
        return {"name": name}


@bp.get("/config")
def get_config():
    return jsonify(config_with_files(user_cfg()))


@bp.put("/config")
def put_config():
    """Saves only known fields (unknown ones are ignored); job board names cannot be changed via the API."""
    new = request.get_json(force=True) or {}
    cfg = user_cfg()
    for key in ("keywords", "exclude_keywords"):
        if is_list(new.get(key)):
            cfg[key] = [str(x).strip() for x in new[key] if is_present(str(x).strip())]
    for key, typ in (("max_pages", int), ("headless", bool), ("location", str)):
        if is_sent(key, new):
            cfg[key] = typ(new[key])
    if is_list(new.get("cv_profiles")):
        cfg["cv_profiles"] = fit.normalize_profiles(new["cv_profiles"])
    if is_list(new.get("my_voivodeships")):
        cfg["my_voivodeships"] = [v for v in new["my_voivodeships"] if is_known_voivodeship(v)]
    if is_dict(new.get("alive_check")):
        ac = cfg.setdefault("alive_check", {})
        if is_sent("after_scrape", new["alive_check"]):
            ac["after_scrape"] = bool(new["alive_check"]["after_scrape"])
        if is_sent("hours", new["alive_check"]):
            ac["hours"] = max(1, to_int(new["alive_check"]["hours"], 24))
    if is_sent("rules", new):
        cfg["rules"] = rules.normalize_rules(new["rules"])
    if is_sent("blacklist", new):
        cfg["blacklist"] = rules.normalize_blacklist(new["blacklist"])
    if is_sent("title_groups", new):
        cfg["title_groups"] = rules.normalize_groups(new["title_groups"])
    if is_sent("rules_auto", new):
        cfg["rules_auto"] = bool(new["rules_auto"])
    if is_dict(new.get("home")):
        cfg["home"] = normalize_home(new["home"], cfg.get("home") or {})
    if is_dict(new.get("travel")) and is_sent("after_scrape", new["travel"]):
        cfg.setdefault("travel", {})["after_scrape"] = bool(new["travel"]["after_scrape"])
    if is_sent("followup_days", new):
        cfg["followup_days"] = min(365, max(1, to_int(new["followup_days"], 14)))
    if is_sent("daily_goal", new):
        cfg["daily_goal"] = pace.goal_of(new)
    for k, v in (new.get("sources") or {}).items():
        if is_known_source(k, cfg) and is_dict(v):
            cfg["sources"][k].update({kk: vv for kk, vv in v.items() if is_editable_source_field(kk)})
    if is_sent("requirements", new):
        cfg["requirements"] = requirements.normalize(new["requirements"])
    if is_dict(new.get("notify")):
        cfg["notify"] = notify.normalize(new["notify"], cfg.get("notify"))
    if is_sent("saved_views", new):
        cfg["saved_views"] = views.normalize(new["saved_views"])
    if is_known_ui_language(new.get("ui_language")):
        cfg["ui_language"] = new["ui_language"]
    if is_sent("cv_details", new):
        cfg["cv_details"] = cv_details.normalize(new["cv_details"])
    user_id = current_user_id()
    settings_store.save(user_id, cfg)
    if is_sent("requirements", new) and user_id == db.LEGACY_OWNER_ID:
        # the Markdown copy that AI agents read (data/requirements.md) – user 1's, like config.json
        requirements.write_markdown(cfg["requirements"], config.DATA_DIR)
    if is_list(new.get("cv_profiles")):  # files of this account's deleted profiles
        cv_files.cleanup(user_id, {p["id"] for p in cfg["cv_profiles"]})
    return jsonify(config_with_files(cfg))
