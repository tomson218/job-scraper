"""Database version 15: built-in job categories replace the job title groups of the settings.

* every saved offer gets its category and subcategory (scraper/parsing/categories.py);
* in each account's settings a rule condition `"group": "<name>"` becomes `"categories": [...]` and a saved view's
  `group=<name>` becomes `categories=...`, both found from the group's name and title patterns. A rule whose group
  cannot be matched to any category is switched off and its name says so – without a condition it would take every
  offer. The `title_groups` setting is removed.
"""
from __future__ import annotations

import json
import sqlite3
from urllib.parse import parse_qsl, urlencode

from scraper.parsing import categories

#: the job title groups of config.default.json before version 15 – what an account without its own groups had
OLD_DEFAULT_GROUPS = [
    {"name": "Warehouse", "patterns": ["magazyn", "warehouse", "logistyk"]},
    {"name": "Production", "patterns": ["produkcj", "operator maszyn", "pracownik produkcji"]},
    {"name": "Data / BI", "patterns": ["data", "dane", "danych", "bi", "etl", "analityk"]},
    {"name": "Frontend / Fullstack", "patterns": ["frontend", "front-end", "fullstack", "full-stack", "react"]},
    {"name": "Python", "patterns": ["python"]},
    {"name": "Tester / QA", "patterns": ["tester", "qa", "test"]},
]
#: added to the name of a rule switched off because its job title group matched no category
UNMATCHED_SUFFIX = " (pick its categories)"


def _backfill(con: sqlite3.Connection) -> None:
    rows = con.execute("SELECT uid, title, tags FROM offers").fetchall()
    con.executemany("UPDATE offers SET category=:category, subcategory=:subcategory WHERE uid=:uid",
                    ({**categories.columns(r["title"], r["tags"]), "uid": r["uid"]} for r in rows))


def _found_key(text: str) -> str | None:
    category, subcategory = categories.classify(text)
    return None if category == categories.OTHER else subcategory or category


def categories_of_group(group: dict) -> list[str]:
    """The categories a job title group stood for: its name and each of its patterns read as a job title."""
    texts = [str(group.get("name") or ""), *[str(p) for p in group.get("patterns") or []]]
    return categories.keys_in([k for k in map(_found_key, texts) if k])


def _groups_by_name(settings: dict) -> dict[str, list[str]]:
    groups = settings.get("title_groups", OLD_DEFAULT_GROUPS)
    valid = [g for g in (groups if isinstance(groups, list) else []) if isinstance(g, dict)]
    return {str(g.get("name") or "").lower(): categories_of_group(g) for g in valid}


def _migrated_rule(rule: dict, groups: dict[str, list[str]]) -> dict:
    when = dict(rule["when"]) if isinstance(rule.get("when"), dict) else {}  # a copy: the stored one stays as it was
    name = str(when.pop("group", "") or "")
    if not name:
        return rule
    found = groups.get(name.lower(), [])
    if found:
        return {**rule, "when": {**when, "categories": found}}
    return {**rule, "when": when, "enabled": False, "name": f"{rule.get('name', '')}{UNMATCHED_SUFFIX}"}


def _group_name(params: list[tuple[str, str]]) -> str | None:
    return next((v for k, v in params if k == "group"), None)


def _categories_param(name: str, groups: dict[str, list[str]]) -> list[tuple[str, str]]:
    found = groups.get(name.lower(), [])
    return [("categories", ",".join(found))] if found else []


def _migrated_path(path: str, groups: dict[str, list[str]]) -> str:
    """`/offers/remote?group=Data+%2F+BI&cv=best` -> `/offers/remote?cv=best&categories=data`."""
    base, _, query = path.partition("?")
    params = parse_qsl(query, keep_blank_values=True)
    name = _group_name(params)
    if name is None:
        return path
    kept = [(k, v) for k, v in params if k != "group"] + _categories_param(name, groups)
    return f"{base}?{urlencode(kept)}" if kept else base


def _migrated_rules(rules: list, groups: dict[str, list[str]]) -> list:
    return [_migrated_rule(dict(r), groups) if isinstance(r, dict) else r for r in rules]


def _migrated_view(view, groups: dict[str, list[str]]):
    if not isinstance(view, dict):
        return view
    return {**view, "path": _migrated_path(str(view.get("path") or ""), groups)}


def _migrated_views(views: list, groups: dict[str, list[str]]) -> list:
    return [_migrated_view(v, groups) for v in views]


_LIST_SETTINGS = (("rules", _migrated_rules), ("saved_views", _migrated_views))


def _migrated_settings(settings: dict) -> dict:
    groups = _groups_by_name(settings)
    out = {k: v for k, v in settings.items() if k != "title_groups"}
    for key, migrate in _LIST_SETTINGS:
        if isinstance(settings.get(key), list):
            out[key] = migrate(settings[key], groups)
    return out


def _migrate_accounts(con: sqlite3.Connection) -> None:
    for row in con.execute("SELECT user_id, settings FROM user_settings").fetchall():
        settings = json.loads(row["settings"])
        migrated = _migrated_settings(settings)
        if migrated != settings:
            con.execute("UPDATE user_settings SET settings=? WHERE user_id=?",
                        (json.dumps(migrated, ensure_ascii=False), row["user_id"]))


def migrate_v15(con: sqlite3.Connection) -> None:
    _backfill(con)
    _migrate_accounts(con)
