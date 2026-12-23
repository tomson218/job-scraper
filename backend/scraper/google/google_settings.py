"""The account's Google settings (key "google" of its personal settings): what the integration may do."""
from __future__ import annotations

from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from scraper.common.predicates import is_dict

DEFAULT_TIME_ZONE = "Europe/Warsaw"
MAX_TOP = 30
MAX_SCAN_DAYS = 60
DEFAULTS = {"top_offers": False, "top_count": 10, "calendar": False, "scan_inbox": False, "scan_days": 14,
            "time_zone": DEFAULT_TIME_ZONE}


def _clamped(value: object, default: int, highest: int) -> int:
    try:
        return max(1, min(highest, int(value)))
    except (TypeError, ValueError):
        return default


def is_time_zone(name: str) -> bool:
    try:
        ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return False
    return True


def _time_zone(value: object) -> str:
    name = str(value or "").strip()
    return name if is_time_zone(name) else DEFAULT_TIME_ZONE


def normalize(raw) -> dict:
    g = raw if is_dict(raw) else {}
    return {
        "top_offers": bool(g.get("top_offers")),
        "top_count": _clamped(g.get("top_count"), DEFAULTS["top_count"], MAX_TOP),
        "calendar": bool(g.get("calendar")),
        "scan_inbox": bool(g.get("scan_inbox")),
        "scan_days": _clamped(g.get("scan_days"), DEFAULTS["scan_days"], MAX_SCAN_DAYS),
        "time_zone": _time_zone(g.get("time_zone")),
    }
