"""Key that signs the JWTs (access and refresh tokens) kept in the login cookies.

Taken from the JOBS_SECRET_KEY environment variable; otherwise generated once and kept in data/secret_key,
so sessions survive a restart. Changing or deleting the key logs everybody out.
"""
from __future__ import annotations

import os
import secrets
from pathlib import Path

from scraper.common.predicates import is_present

FILE_NAME = "secret_key"


def load(data_dir: Path) -> str:
    from_env = os.environ.get("JOBS_SECRET_KEY", "").strip()
    if is_present(from_env):
        return from_env
    path = data_dir / FILE_NAME
    if path.exists():
        return path.read_text(encoding="utf-8").strip()
    key = secrets.token_hex(32)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(key, encoding="utf-8")
    return key
