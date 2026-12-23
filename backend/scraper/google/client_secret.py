"""The user's own OAuth client (Google Cloud → APIs & Services → Credentials), saved as data/google_client_secret.json.

Both client types Google offers work: "Web application" (key "web") and "Desktop app" (key "installed").
"""
from __future__ import annotations

import json
from pathlib import Path

from scraper.common.predicates import is_dict
from scraper.settings import config

FILE_NAME = "google_client_secret.json"
CLIENT_KEYS = ("web", "installed")


def path() -> Path:
    return config.DATA_DIR / FILE_NAME


def _read(file: Path) -> dict:
    try:
        data = json.loads(file.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if is_dict(data) else {}


def _client_part(data: dict) -> dict:
    parts = [data[k] for k in CLIENT_KEYS if is_dict(data.get(k))]
    return parts[0] if parts else {}


def is_complete(client: dict) -> bool:
    return bool(client.get("client_id")) and bool(client.get("client_secret"))


def load() -> dict | None:
    """{"client_id", "client_secret"} – or None when the file is missing or is not an OAuth client."""
    client = _client_part(_read(path()))
    if not is_complete(client):
        return None
    return {"client_id": str(client["client_id"]), "client_secret": str(client["client_secret"])}
