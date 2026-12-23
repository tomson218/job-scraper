"""Idle SQLite connections kept open between requests (JOBS_SQLITE_KEEP_OPEN=1, set in docker-compose.yml).

In Docker on Windows / macOS the database lives in a folder mounted from the host, and every page SQLite reads crosses
into the virtual machine: one pass over a 40 MB offers table took ~1.4 s, and a fresh connection starts with an empty
page cache. A connection that stays open keeps its cache – SQLite checks the file's change counter at the start of
every transaction and reloads only when someone (another thread, the scheduler, a command-line run) wrote in between.

Off by default: local runs read the disk directly and gain little, and tests get a fresh database every time.
"""
from __future__ import annotations

import os
import sqlite3
import threading
from pathlib import Path
from typing import Callable

#: at most this many idle connections per database (gunicorn runs 8 threads)
POOL_SIZE = 8
#: page cache of every kept connection (KiB; the offers database is ~40 MB)
CACHE_KIB = 64 * 1024

_lock = threading.Lock()
_idle: list[tuple[Path, sqlite3.Connection]] = []


def is_enabled() -> bool:
    return os.environ.get("JOBS_SQLITE_KEEP_OPEN", "").lower() in ("1", "true", "yes")


def _is_for(entry: tuple[Path, sqlite3.Connection], path: Path) -> bool:
    return entry[0] == path


def take(path: Path, open_new: Callable[[], sqlite3.Connection]) -> sqlite3.Connection:
    """An idle connection to `path`, or a new one with a big page cache."""
    with _lock:
        found = next((i for i, entry in enumerate(_idle) if _is_for(entry, path)), None)
        if found is not None:
            return _idle.pop(found)[1]
    con = open_new()
    con.execute(f"PRAGMA cache_size=-{CACHE_KIB}")
    return con


def _is_full(path: Path) -> bool:
    return sum(1 for entry in _idle if _is_for(entry, path)) >= POOL_SIZE


def give_back(path: Path, con: sqlite3.Connection) -> None:
    """Keeps the connection for the next request – or closes it when enough are already waiting."""
    if con.in_transaction:
        con.rollback()  # never hand on a half-done transaction (the caller's `with con` normally ended it)
    with _lock:
        if not _is_full(path):
            _idle.append((path, con))
            return
    con.close()


def close_all() -> None:
    """Closes every idle connection (tests, or before the database file is moved)."""
    with _lock:
        idle = list(_idle)
        _idle.clear()
    for _, con in idle:
        con.close()


def idle_count() -> int:
    with _lock:
        return len(_idle)
