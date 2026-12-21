"""What a run does, read from the settings, and its statistics added up."""
from __future__ import annotations

from scraper.accounts import users
from scraper.settings import config, settings_store


def is_source_enabled(cfg: dict, cls, only: list[str] | None) -> bool:
    """Switched on in the settings and, when the run names job boards, one of them."""
    return cfg["sources"].get(cls.key, {}).get("enabled", True) and (not only or cls.key in only)


def is_alive_check_wanted(cfg: dict, check_alive: bool | None) -> bool:
    """The caller decides; when it does not, the settings do (on by default)."""
    if check_alive is None:
        return (cfg.get("alive_check") or {}).get("after_scrape", True)
    return check_alive


def new_total(stats: dict) -> int:
    return sum(s.get("new", 0) for s in stats.values())


def is_travel_after_fetch(cfg: dict) -> bool:
    return bool((cfg.get("travel") or {}).get("after_scrape", True))


def is_rules_auto(cfg: dict) -> bool:
    return bool(cfg.get("rules_auto", True))


def is_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def added(total: dict, part: dict) -> dict:
    """Commute statistics of several accounts added up (the panel shows one progress line)."""
    return {**total, **{k: total.get(k, 0) + v if is_number(v) else v for k, v in part.items()}}


def alive_config() -> dict:
    """Shared settings + the excluding phrases of every account (each account's rules read only its own)."""
    cfg = config.load()
    phrases = settings_store.blacklist_phrases_of_everyone(users.all_ids())
    return {**cfg, "blacklist": {**(cfg.get("blacklist") or {}), "phrases": phrases}}
