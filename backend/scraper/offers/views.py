"""Saved filter views: a name + the panel address of the offer list with its filters (config "saved_views")."""
from __future__ import annotations

from scraper.common.predicates import is_dict, is_list, is_present

MAX_VIEWS = 30
MAX_NAME = 60
MAX_PATH = 1000


def is_offers_path(path: str) -> bool:
    return path.startswith("/offers/")


def is_new_name(name: str, seen: set[str]) -> bool:
    return name.lower() not in seen


def normalize(views: object) -> list[dict]:
    """[{"name", "path"}] – only offer list addresses, unique names (ignoring case), at most MAX_VIEWS."""
    out: list[dict] = []
    seen: set[str] = set()
    for view in views if is_list(views) else []:
        if not is_dict(view):
            continue
        name = str(view.get("name") or "").strip()[:MAX_NAME]
        path = str(view.get("path") or "")[:MAX_PATH]
        if is_present(name) and is_offers_path(path) and is_new_name(name, seen):
            seen.add(name.lower())
            out.append({"name": name, "path": path})
    return out[:MAX_VIEWS]
