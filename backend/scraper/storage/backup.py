"""Dated copies of offers.db and config.json in data/backups/, made before each fetch."""
from __future__ import annotations

import re
import shutil
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path

from scraper.settings import config
from scraper.storage import db

#: how many newest backups are kept
KEEP = 5
#: names of the folders made here – anything else in data/backups/ is never deleted
STAMP_FORMAT = "%Y-%m-%d_%H-%M-%S-%f"
STAMP_PATTERN = re.compile(r"\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}-\d{6}")
UNFINISHED_SUFFIX = ".partial"


def _is_file(path: Path) -> bool:
    return path.is_file()


def _is_backup(path: Path) -> bool:
    return path.is_dir() and STAMP_PATTERN.fullmatch(path.name) is not None


def _copy_database(source: Path, target: Path) -> None:
    """SQLite's backup API: includes changes that are still only in the -wal file."""
    with closing(sqlite3.connect(source, timeout=30)) as src, closing(sqlite3.connect(target)) as dst:
        src.backup(dst)
        dst.execute("PRAGMA journal_mode=DELETE")  # the copy is a single file


def _prune(root: Path) -> None:
    backups = sorted(path for path in root.iterdir() if _is_backup(path))
    for old in backups[:-KEEP]:
        shutil.rmtree(old)


def create() -> Path | None:
    """Copies the database and the settings to a new dated folder; returns it (None: nothing to copy yet)."""
    has_database = _is_file(db.DB_PATH)
    has_config = _is_file(config.USER_PATH)
    if not (has_database or has_config):
        return None
    root = config.DATA_DIR / "backups"
    target = root / datetime.now().strftime(STAMP_FORMAT)
    # filled under another name first, so a failed copy never counts as a backup
    unfinished = target.with_name(target.name + UNFINISHED_SUFFIX)
    unfinished.mkdir(parents=True)
    try:
        if has_database:
            _copy_database(db.DB_PATH, unfinished / db.DB_PATH.name)
        if has_config:
            shutil.copy2(config.USER_PATH, unfinished / config.USER_PATH.name)
        unfinished.rename(target)
    finally:
        shutil.rmtree(unfinished, ignore_errors=True)
    _prune(root)
    return target
