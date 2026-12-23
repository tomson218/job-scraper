"""Redis index of the offers by job category and subcategory: which offers are in "Backend" or "Backend › Python".

Keys (one set of offer uids per category and per subcategory, for the current version of the offers' categories):

* `jobs:category:<schema version>:<categories version>:<key>` – e.g. `...:backend`, `...:backend.python`, `...:other`;
* `jobs:category:<schema version>:<categories version>:ready` – the index of that version is complete.

The categories version (`offer_cache.CATEGORIES_KEY`) grows when offers are saved by a fetch or an admin corrects
one – the only changes that add offers or move them to another category; the online check and the users' own changes
leave the index alone. After a change the next lookup builds the index of the new version from SQLite once, and the
old keys simply expire (`TTL_SECONDS`).

The category filter of scraper/storage/db_filters.py reads the matching uids with one SUNION instead of comparing the
columns of every offer. SQLite stays the only place offers are stored; with Redis off or failing the lookup returns
None and the filter compares the `category` / `subcategory` columns instead.
"""
from __future__ import annotations

from typing import Callable, Iterable

from scraper.storage import cache, offer_cache
from scraper.storage.db_schema import SCHEMA_VERSION
from scraper.storage.redis_backed import RedisBacked, decoded, version

PREFIX = f"{cache.PREFIX}category:"
TTL_SECONDS = 24 * 3600

ALL_SQL = "SELECT uid, category, subcategory FROM offers WHERE dup_of IS NULL"


def members(rows: Iterable) -> dict[str, list[str]]:
    """{category or subcategory key: uids} of (uid, category, subcategory) rows – an offer is in both of its keys."""
    out: dict[str, list[str]] = {}
    for uid, category, subcategory in rows:
        for key in filter(None, (category, subcategory)):
            out.setdefault(key, []).append(uid)
    return out


class CategoryIndex(RedisBacked):
    """`load_rows()` gives the (uid, category, subcategory) rows of all listed offers (default: from SQLite)."""

    def __init__(self, client=None, load_rows: Callable[[], list] | None = None):
        super().__init__(client)
        self.load_rows = load_rows or _rows_from_database

    def _prefix(self) -> str:
        # the schema version: an index built before an upgrade (other categories) is never read
        return f"{PREFIX}{SCHEMA_VERSION}:{version(self.client.get(offer_cache.CATEGORIES_KEY))}:"

    def _build(self, prefix: str) -> None:
        pipe = self.client.pipeline()
        for key, uids in members(self.load_rows()).items():
            pipe.sadd(prefix + key, *uids)
            pipe.expire(prefix + key, TTL_SECONDS)
        pipe.set(prefix + "ready", 1, ex=TTL_SECONDS)
        pipe.execute()

    def _lookup(self, keys: list[str]) -> list[str]:
        prefix = self._prefix()
        if not self.client.exists(prefix + "ready"):
            self._build(prefix)
        return [decoded(u) for u in self.client.sunion([prefix + k for k in keys])]

    def uids(self, keys: list[str]) -> list[str] | None:
        """The offers in any of the categories / subcategories `keys`; None = index off (use the columns)."""
        if not keys:
            return None
        return self._safe(lambda: self._lookup(keys), None)


def _rows_from_database() -> list:
    from scraper.storage import db  # here, not at the top: db -> db_filters -> this module
    with db.connect() as con:
        return [tuple(r) for r in con.execute(ALL_SQL)]


_instance: CategoryIndex | None = None


def get() -> CategoryIndex:
    """The index of this process (shares the Redis connection with the other caches)."""
    global _instance
    if _instance is None:
        _instance = CategoryIndex(cache.get().client)
    return _instance
