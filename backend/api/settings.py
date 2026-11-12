"""Ustawienia (config.json): odczyt i zapis z walidacją."""
from flask import Blueprint, jsonify, request

from api.common import to_int
from scraper import config, cv_files, fit, geo

bp = Blueprint("settings", __name__)


def config_with_files(cfg: dict) -> dict:
    """Do profili CV dopisuje informację o wgranym pliku (nie zapisujemy jej w config.json)."""
    out = dict(cfg)
    out["cv_profiles"] = [{**p, "file": cv_files.info(p["id"])} for p in fit.normalize_profiles(cfg.get("cv_profiles"))]
    return out


@bp.get("/config")
def get_config():
    return jsonify(config_with_files(config.load()))


@bp.put("/config")
def put_config():
    """Zapisuje tylko znane pola (nieznane są ignorowane); nazw portali nie da się zmienić z API."""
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
    for k, v in (new.get("sources") or {}).items():
        if k in cfg["sources"] and isinstance(v, dict):
            cfg["sources"][k].update({kk: vv for kk, vv in v.items() if kk in ("enabled", "list_urls", "link_pattern")})
    config.save(cfg)
    if isinstance(new.get("cv_profiles"), list):  # pliki usuniętych profili
        cv_files.cleanup({p["id"] for p in cfg["cv_profiles"]})
    return jsonify(config_with_files(cfg))
