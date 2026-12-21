"""The common base of the optional Redis caches and indexes: a Redis client or none, and errors that never escape."""
from __future__ import annotations

from typing import Callable


def decoded(raw: object) -> str | None:
    """A Redis value as text (redis-py returns bytes, fakeredis may return str)."""
    return raw.decode() if isinstance(raw, bytes) else raw


def version(raw: object) -> str:
    """A version counter as text; a missing counter is version 0."""
    return str(decoded(raw) or 0)


class RedisBacked:
    """Works with a Redis client (redis.Redis or fakeredis) or without one (client=None: off)."""

    def __init__(self, client=None):
        self.client = client

    @property
    def is_on(self) -> bool:
        return self.client is not None

    def _safe(self, action: Callable, fallback):
        """`action()` – or `fallback` when Redis is off, down or busy (the caller then works as without Redis)."""
        if not self.is_on:
            return fallback
        try:
            return action()
        except Exception:
            return fallback
