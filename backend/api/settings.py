"""Settings (per account, in user_settings): read and write with validation."""
from flask import Blueprint, jsonify, request

from api.common import to_int
from api.session import current_user_id, user_cfg
from scraper.settings import config, search_phrases, settings_store
from scraper.cv import cv_details, cv_files, fit
from scraper.storage import db
from scraper.parsing import regions
from scraper.jobs import notify
from scraper.google import google_settings
from scraper.insights import pace
from scraper.offers import requirements, requirements_markdown, views
from scraper.rules import rules
from scraper.common.predicates import is_dict, is_list, is_present

bp = Blueprint("settings", __name__)


def config_with_files(cfg: dict) -> dict:
    """Adds uploaded-file info to CV profiles (it is not stored with the settings)."""
    out = dict(cfg)
    out["rules"] = rules.normalize_rules(cfg.get("rules"))
    out["blacklist"] = rules.normalize_blacklist(cfg.get("blacklist"))
    out["requirements"] = requirements.normalize(cfg.get("requirements"))
    out["saved_views"] = views.normalize(cfg.get("saved_views"))
    out["notify"] = notify.public(cfg.get("notify"))  # never the SMTP password
    out["cv_profiles"] = [{**p, "file": cv_files.info(current_user_id(), p["id"])} for p in fit.normalize_profiles(cfg.get("cv_profiles"))]
    out["cv_details"] = cv_details.normalize(cfg.get("cv_details"))
    out["google"] = google_settings.normalize(cfg.get("google"))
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
    return value in regions.VOIVODESHIPS


def is_known_source(name: str, cfg: dict) -> bool:
    return name in cfg["sources"]


def is_editable_source_field(field: str) -> bool:
    return field in ("enabled", "list_urls", "link_pattern")


def has_coordinates(home: dict) -> bool:
    return not (is_blank_coordinate(home.get("lat")) or is_blank_coordinate(home.get("lon")))


def is_owner(user_id: int) -> bool:
    return user_id == db.LEGACY_OWNER_ID


def _clamped(value: object, limit: float) -> float:
    return max(-limit, min(limit, float(value)))


def _kept_coordinates(name: str, old: dict) -> dict:
    """The saved coordinates, as long as the home keeps its name (a new name = geocode again)."""
    if is_same_name(name, old) and is_present(old.get("lat")):
        return {"lat": old.get("lat"), "lon": old.get("lon")}
    return {}


def normalize_home(new: dict, old: dict) -> dict:
    """Home (commute origin): name + optional coordinates. A new name without coordinates = geocode again."""
    name = str(new.get("name") or "").strip()[:120] or "Jędrzejów"
    if not has_coordinates(new):
        return {"name": name, **_kept_coordinates(name, old)}
    try:
        return {"name": name, "lat": _clamped(new["lat"], 90.0), "lon": _clamped(new["lon"], 180.0)}
    except (TypeError, ValueError):
        return {"name": name}


def _phrases(values: list) -> list[str]:
    return [str(x).strip() for x in values if is_present(str(x).strip())]


def _known_voivodeships(values: list) -> list[str]:
    return [v for v in values if is_known_voivodeship(v)]


def _followup_days(value: object) -> int:
    return min(365, max(1, to_int(value, 14)))


#: list fields: saved when the body has a list, through their check
_LIST_FIELDS = {"keywords": _phrases, "exclude_keywords": _phrases, "cv_profiles": fit.normalize_profiles,
                "my_voivodeships": _known_voivodeships, search_phrases.ROLES_KEY: search_phrases.known_roles,
                search_phrases.SKILLS_KEY: search_phrases.known_skills}
#: fields saved whenever they are sent, through their check
_SENT_FIELDS = {"max_pages": int, "headless": bool, "location": str, "rules": rules.normalize_rules,
                "blacklist": rules.normalize_blacklist, "rules_auto": bool,
                "followup_days": _followup_days, "requirements": requirements.normalize,
                "saved_views": views.normalize, "cv_details": cv_details.normalize,
                "google": google_settings.normalize}


def _save_lists(new: dict, cfg: dict) -> None:
    for key, check in _LIST_FIELDS.items():
        if is_list(new.get(key)):
            cfg[key] = check(new[key])


def _save_sent(new: dict, cfg: dict) -> None:
    for key, check in _SENT_FIELDS.items():
        if is_sent(key, new):
            cfg[key] = check(new[key])


def _save_alive_check(new: dict, cfg: dict) -> None:
    sent = new.get("alive_check")
    if not is_dict(sent):
        return
    saved = cfg.setdefault("alive_check", {})
    if is_sent("after_scrape", sent):
        saved["after_scrape"] = bool(sent["after_scrape"])
    if is_sent("hours", sent):
        saved["hours"] = max(1, to_int(sent["hours"], 24))


def _save_home(new: dict, cfg: dict) -> None:
    if is_dict(new.get("home")):
        cfg["home"] = normalize_home(new["home"], cfg.get("home") or {})
    travel = new.get("travel")
    if is_dict(travel) and is_sent("after_scrape", travel):
        cfg.setdefault("travel", {})["after_scrape"] = bool(travel["after_scrape"])


def _editable(fields: dict) -> dict:
    return {k: v for k, v in fields.items() if is_editable_source_field(k)}


def _save_sources(new: dict, cfg: dict) -> None:
    """Only enabled / list_urls / link_pattern of the known job boards – their names cannot be changed."""
    for name, fields in (new.get("sources") or {}).items():
        if is_known_source(name, cfg) and is_dict(fields):
            cfg["sources"][name].update(_editable(fields))


def _save_personal(new: dict, cfg: dict) -> None:
    if is_sent("daily_goal", new):
        cfg["daily_goal"] = pace.goal_of(new)
    if is_dict(new.get("notify")):
        cfg["notify"] = notify.normalize(new["notify"], cfg.get("notify"))
    if is_known_ui_language(new.get("ui_language")):
        cfg["ui_language"] = new["ui_language"]


_SAVERS = (_save_lists, _save_sent, _save_alive_check, _save_home, _save_sources, _save_personal)


def _after_save(new: dict, cfg: dict, user_id: int) -> None:
    if is_sent("requirements", new) and is_owner(user_id):
        # the Markdown copy that AI agents read (data/requirements.md) – user 1's, like config.json
        requirements_markdown.write_markdown(cfg["requirements"], config.DATA_DIR)
    if is_list(new.get("cv_profiles")):  # files of this account's deleted profiles
        cv_files.cleanup(user_id, {p["id"] for p in cfg["cv_profiles"]})


@bp.get("/config")
def get_config():
    return jsonify(config_with_files(user_cfg()))


@bp.put("/config")
def put_config():
    """Saves only known fields (unknown ones are ignored); job board names cannot be changed via the API."""
    new = request.get_json(force=True) or {}
    cfg = user_cfg()
    for save in _SAVERS:
        save(new, cfg)
    user_id = current_user_id()
    settings_store.save(user_id, cfg)
    _after_save(new, cfg, user_id)
    return jsonify(config_with_files(cfg))
