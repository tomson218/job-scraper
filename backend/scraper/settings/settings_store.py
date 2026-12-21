"""Settings of one account = the shared scraping settings + that account's personal settings.

* Shared (data/config.json, the same for every account): which job boards, search phrases, pages, delays, browser
  window, extra cities and the online check – a fetch serves everybody.
* Personal (table user_settings, one JSON row per account): CV profiles, rules, blacklists, job groups,
  requirements, notifications, home and commute, regions, saved views, follow-up days.

Migration v10 seeded user 1's row with the old single-user config. data/config.json keeps mirroring user 1's
personal settings too, so the files the owner knows (and the command-line scripts) stay up to date.
"""
from __future__ import annotations

import json

from scraper.settings import config
from scraper.storage import db
from scraper.common.predicates import is_list, is_none
from scraper.storage.db_migrations_accounts import LEGACY_OWNER_ID
from scraper.storage.db_time import now

#: settings every account shares (stored only in data/config.json)
SHARED_KEYS = ("keywords", "exclude_keywords", "location", "max_pages", "delay_seconds", "headless", "port",
               "sources", "extra_cities", "alive_check", "search_roles", "search_skills", "_migrations")


def is_shared_key(key: str) -> bool:
    return key in SHARED_KEYS


def is_owner(user_id: int) -> bool:
    return user_id == LEGACY_OWNER_ID


def _stored(user_id: int) -> dict | None:
    with db.connect() as con:
        row = con.execute("SELECT settings FROM user_settings WHERE user_id=?", (user_id,)).fetchone()
    return None if is_none(row) else json.loads(row["settings"])


def _personal(cfg: dict) -> dict:
    return {k: v for k, v in cfg.items() if not is_shared_key(k)}


def _shared(cfg: dict) -> dict:
    return {k: v for k, v in cfg.items() if is_shared_key(k)}


def load(user_id: int) -> dict:
    """The account's full settings: shared ones from config.json, personal ones from their row (or defaults)."""
    shared = config.load()
    stored = _stored(user_id)
    if is_none(stored):
        personal = _personal(shared if is_owner(user_id) else config.default_config())
    else:
        personal = _personal(config.merge_with_defaults(stored))
    return {**personal, **_shared(shared)}


def save(user_id: int, cfg: dict) -> None:
    """Personal settings go to the account's row, shared ones to config.json (with user 1's personal mirror)."""
    personal = _personal(cfg)
    with db.write_lock, db.connect() as con:
        con.execute("INSERT INTO user_settings(user_id, settings, updated_at) VALUES(?,?,?) "
                    "ON CONFLICT(user_id) DO UPDATE SET settings=excluded.settings, updated_at=excluded.updated_at",
                    (user_id, json.dumps(personal, ensure_ascii=False), now()))
    file_cfg = cfg if is_owner(user_id) else {**config.load(), **_shared(cfg)}
    config.save(file_cfg)


def blacklist_phrases_of_everyone(user_ids: list[int]) -> list[str]:
    """Excluding phrases of all accounts – the online check looks for each of them in the offer text once."""
    phrases: dict[str, None] = {}
    for user_id in user_ids:
        for phrase in (load(user_id).get("blacklist") or {}).get("phrases") or []:
            phrases.setdefault(phrase, None)
    return list(phrases)


def profile_ids(user_id: int) -> set[str]:
    profiles = load(user_id).get("cv_profiles")
    return {p.get("id") for p in profiles if isinstance(p, dict) and p.get("id")} if is_list(profiles) else set()
