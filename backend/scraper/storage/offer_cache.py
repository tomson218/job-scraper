"""Redis cache of what the panel reads about offers: the offer list, all matching uids and the panel metadata.

SQLite stays the only place offers are stored. Redis keeps the finished JSON answers for a short time, so the same
list asked for again (switching tabs, paging back, several open tabs, polling) skips the SQL query and the CV scoring.

Keys:

* `jobs:offers:catalog`  – version of the shared offers; +1 whenever any offer changes (fetch, online check, an admin's
  edit, a finished background job);
* `jobs:offers:user:<id>` – version of one account's own data; +1 whenever they change something (status, note,
  settings, sections...);
* `jobs:offers:read:<id>:<catalog version>:<user version>:<hash of the request>` – the answer, kept
  JOBS_CACHE_OFFERS_SECONDS (default 300).

A change only bumps a version, so an answer saved before it is never read again and simply expires – no key scanning
and no stale lists. The TTL bounds what depends on the clock (e.g. "last 7 days").

On only when REDIS_URL is set and Redis answers (the connection of scraper/storage/cache.py is reused); otherwise, and on
any Redis error, every read goes to the database as before.
"""
from __future__ import annotations

import hashlib
from typing import Callable

from scraper.storage import cache

PREFIX = f"{cache.PREFIX}offers:"
CATALOG_KEY = f"{PREFIX}catalog"
DEFAULT_SECONDS = 300


def user_key(user_id: int) -> str:
    return f"{PREFIX}user:{user_id}"


def _version(raw: object) -> str:
    return raw.decode() if isinstance(raw, bytes) else str(raw or 0)


class ReadCache:
    """Works with a Redis client (redis.Redis or fakeredis) or without one (client=None: cache off)."""

    def __init__(self, client=None, ttl_seconds: int = DEFAULT_SECONDS):
        self.client = client
        self.ttl = ttl_seconds

    @property
    def is_on(self) -> bool:
        return self.client is not None

    def _safe(self, action: Callable, fallback):
        if not self.is_on:
            return fallback
        try:
            return action()
        except Exception:  # Redis down or busy – behave as if there were no cache
            return fallback

    def key_for(self, user_id: int, request_key: str) -> str | None:
        """Key of the answer to `request_key` for this account and the current data; None = cache unusable."""
        versions = self._safe(lambda: self.client.mget([CATALOG_KEY, user_key(user_id)]), None)
        if versions is None:
            return None
        catalog, own = (_version(v) for v in versions)
        digest = hashlib.sha1(request_key.encode()).hexdigest()
        return f"{PREFIX}read:{user_id}:{catalog}:{own}:{digest}"

    def read(self, key: str) -> str | None:
        raw = self._safe(lambda: self.client.get(key), None)
        return raw.decode() if isinstance(raw, bytes) else raw

    def save(self, key: str, body: str) -> None:
        self._safe(lambda: self.client.set(key, body, ex=self.ttl), None)

    def catalog_changed(self) -> None:
        """The shared offers changed: every account's saved answers are out of date."""
        self._safe(lambda: self.client.incr(CATALOG_KEY), None)

    def user_changed(self, user_id: int) -> None:
        """One account's own data changed: only their saved answers are out of date."""
        self._safe(lambda: self.client.incr(user_key(user_id)), None)


_instance: ReadCache | None = None


def get() -> ReadCache:
    """The read cache of this process (shares the Redis connection with the search cache)."""
    global _instance
    if _instance is None:
        _instance = ReadCache(cache.get().client, cache.env_int("JOBS_CACHE_OFFERS_SECONDS", DEFAULT_SECONDS))
    return _instance
