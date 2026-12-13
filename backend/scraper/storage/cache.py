"""Optional Redis cache: search results per job board and phrase, and the URLs of expired offers.

* Search results – `jobs:search:<hash of board, phrase, pages>`, JSON list of offers, kept JOBS_CACHE_SEARCH_MINUTES
  (default 120). A fetch repeated within that time reads the phrase from the cache instead of asking the board again.
* Expired offers – `jobs:expired:<hash of the URL>`, kept JOBS_CACHE_EXPIRED_DAYS (default 30). Set by the online check
  (and filled from the database once per period); offers a board still lists after they expired are skipped when
  fetching.

On only when REDIS_URL is set (Docker Compose sets it) and Redis answers; otherwise every call is a no-op and the
app works as before. A Redis error never stops a fetch: it counts as a cache miss.
"""
from __future__ import annotations

import hashlib
import json
import os
from dataclasses import asdict
from typing import Callable, Iterable

from scraper.parsing.geo import norm
from scraper.parsing.models import Offer
from scraper.parsing.textutil import canonical_url

PREFIX = "jobs:"
WARM_FLAG = f"{PREFIX}expired:warm"
DEFAULT_SEARCH_MINUTES = 120
DEFAULT_EXPIRED_DAYS = 30


def _env_int(name: str, default: int) -> int:
    value = os.environ.get(name, "").strip()
    return int(value) if value.isdigit() and int(value) > 0 else default


def _hash(text: str) -> str:
    return hashlib.sha1(text.encode()).hexdigest()


def search_key(source: str, term: str, pages: int) -> str:
    return f"{PREFIX}search:{_hash(f'{source}|{norm(term)}|{pages}')}"


def expired_key(url: str) -> str:
    return f"{PREFIX}expired:{_hash(canonical_url(url))}"


class OfferCache:
    """Works with a Redis client (redis.Redis or fakeredis) or without one (client=None: cache off)."""

    def __init__(self, client=None, search_minutes: int = DEFAULT_SEARCH_MINUTES,
                 expired_days: int = DEFAULT_EXPIRED_DAYS):
        self.client = client
        self.search_ttl = search_minutes * 60
        self.expired_ttl = expired_days * 86400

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

    # --- search results -------------------------------------------------------------------------------------------

    def cached_search(self, source: str, term: str, pages: int) -> list[Offer] | None:
        raw = self._safe(lambda: self.client.get(search_key(source, term, pages)), None)
        return [Offer(**o) for o in json.loads(raw)] if raw else None

    def save_search(self, source: str, term: str, pages: int, offers: list[Offer]) -> None:
        body = json.dumps([asdict(o) for o in offers], ensure_ascii=False)
        self._safe(lambda: self.client.set(search_key(source, term, pages), body, ex=self.search_ttl), None)

    def search(self, source: str, term: str, pages: int, run: Callable[[], list[Offer]]) -> tuple[list[Offer], bool]:
        """(offers, came from the cache). `run` asks the job board; its errors are not cached."""
        cached = self.cached_search(source, term, pages)
        if cached is not None:
            return cached, True
        offers = run()
        self.save_search(source, term, pages, offers)
        return offers, False

    # --- expired offers -------------------------------------------------------------------------------------------

    def mark_expired(self, urls: Iterable[str]) -> None:
        def write():
            pipe = self.client.pipeline()
            for url in urls:
                pipe.set(expired_key(url), 1, ex=self.expired_ttl)
            pipe.execute()
        self._safe(write, None)

    def forget_expired(self, url: str) -> None:
        self._safe(lambda: self.client.delete(expired_key(url)), None)

    def expired_urls(self, urls: list[str]) -> set[str]:
        """The URLs from `urls` known to be expired."""
        if not urls:
            return set()
        flags = self._safe(lambda: self.client.mget([expired_key(u) for u in urls]), [None] * len(urls))
        return {url for url, flag in zip(urls, flags) if flag is not None}

    def warm_expired(self, load_urls: Callable[[], list[str]]) -> int:
        """Copies the expired offers from the database once per period (e.g. after Redis started empty)."""
        is_first = self._safe(lambda: self.client.set(WARM_FLAG, 1, nx=True, ex=self.expired_ttl), False)
        if not is_first:
            return 0
        urls = load_urls()
        self.mark_expired(urls)
        return len(urls)


def _connect():
    url = os.environ.get("REDIS_URL", "").strip()
    if not url:
        return None
    try:
        import redis
        client = redis.Redis.from_url(url, socket_timeout=2, socket_connect_timeout=2)
        client.ping()
        return client
    except Exception:
        return None


_instance: OfferCache | None = None


def get() -> OfferCache:
    """The cache of this process (connects on first use)."""
    global _instance
    if _instance is None:
        _instance = OfferCache(_connect(), _env_int("JOBS_CACHE_SEARCH_MINUTES", DEFAULT_SEARCH_MINUTES),
                               _env_int("JOBS_CACHE_EXPIRED_DAYS", DEFAULT_EXPIRED_DAYS))
    return _instance
