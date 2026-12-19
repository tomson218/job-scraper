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


def _view(view: dict) -> dict:
    return {"name": str(view.get("name") or "").strip()[:MAX_NAME], "path": str(view.get("path") or "")[:MAX_PATH]}


def is_usable(view: dict, seen: set[str]) -> bool:
    return is_present(view["name"]) and is_offers_path(view["path"]) and is_new_name(view["name"], seen)


def normalize(views: object) -> list[dict]:
    """[{"name", "path"}] – only offer list addresses, unique names (ignoring case), at most MAX_VIEWS."""
    out: list[dict] = []
    seen: set[str] = set()
    for view in [_view(v) for v in (views if is_list(views) else []) if is_dict(v)]:
        if is_usable(view, seen):
            seen.add(view["name"].lower())
            out.append(view)
    return out[:MAX_VIEWS]
