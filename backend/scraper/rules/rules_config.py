"""Cleaning rules, blacklists and job title groups from the API / config.json."""
from __future__ import annotations

from scraper.parsing import geo

ACTION_STATUSES = ("interesting", "rejected", "hidden")
_LIST_KEYS = ("voi", "contract_only", "contract_any", "levels", "title_any", "company_any", "sources")


def _str_list(v) -> list[str]:
    return [str(x).strip() for x in (v or []) if str(x).strip()] if isinstance(v, list) else []


def _num(v) -> int | None:
    if v is None or v == "" or isinstance(v, bool):
        return None
    try:
        return max(0, int(float(v)))
    except (TypeError, ValueError):
        return None


def _dict_or_empty(value) -> dict:
    return value if isinstance(value, dict) else {}


def _unique_id(rid: str, ids: set[str]) -> str:
    while rid in ids:
        rid += "_"
    ids.add(rid)
    return rid


def _when(w: dict) -> dict:
    when: dict = {k: _str_list(w.get(k)) for k in _LIST_KEYS}
    when["voi"] = [v for v in when["voi"] if v in geo.VOIVODESHIPS]
    when["remote"] = bool(w.get("remote"))
    when["my_voi"] = bool(w.get("my_voi"))
    when["min_salary"] = _num(w.get("min_salary")) or 0
    when["max_years"] = _num(w.get("max_years"))   # None = no condition; 0 = no experience
    when["max_km"] = _num(w.get("max_km"))         # None = no condition; commute from home at most this many km
    when["group"] = str(w.get("group") or "")
    return when


def _action(a: dict) -> dict:
    return {"status": a["status"]} if a.get("status") in ACTION_STATUSES else {"starred": 1}


def _rule(r: dict, i: int, ids: set[str]) -> dict:
    rid = _unique_id(str(r.get("id") or f"r{i + 1}")[:40], ids)
    return {"id": rid, "name": str(r.get("name") or rid)[:120], "enabled": r.get("enabled", True) is not False,
            "when": _when(_dict_or_empty(r.get("when"))), "action": _action(_dict_or_empty(r.get("action")))}


def normalize_rules(rules) -> list[dict]:
    """Cleans rules from the API / config.json (drops unknown fields, fills in missing ones)."""
    ids: set[str] = set()
    return [_rule(r, i, ids) for i, r in enumerate(rules if isinstance(rules, list) else []) if isinstance(r, dict)]


def normalize_blacklist(bl) -> dict:
    bl = bl if isinstance(bl, dict) else {}
    return {k: _str_list(bl.get(k)) for k in ("titles", "companies", "phrases")}


def _group(g: dict) -> dict:
    name = str(g.get("name") or "").strip()[:60]
    patterns = _str_list(g.get("patterns")) or ([name] if name else [])
    return {"name": name, "patterns": patterns[:30]}


def is_new_group(name: str, seen: set[str]) -> bool:
    return bool(name) and name.lower() not in seen


def normalize_groups(groups) -> list[dict]:
    """[{"name": "Magazyn", "patterns": ["magazyn", "warehouse"]}] – without empty or repeated names."""
    out, seen = [], set()
    for g in [_group(g) for g in (groups if isinstance(groups, list) else []) if isinstance(g, dict)]:
        if is_new_group(g["name"], seen):
            seen.add(g["name"].lower())
            out.append(g)
    return out
