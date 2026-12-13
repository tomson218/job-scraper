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


def normalize_rules(rules) -> list[dict]:
    """Cleans rules from the API / config.json (drops unknown fields, fills in missing ones)."""
    out, ids = [], set()
    for i, r in enumerate(rules if isinstance(rules, list) else []):
        if not isinstance(r, dict):
            continue
        rid = str(r.get("id") or f"r{i + 1}")[:40]
        while rid in ids:
            rid += "_"
        ids.add(rid)
        w = r.get("when") if isinstance(r.get("when"), dict) else {}
        when: dict = {k: _str_list(w.get(k)) for k in _LIST_KEYS}
        when["voi"] = [v for v in when["voi"] if v in geo.VOIVODESHIPS]
        when["remote"] = bool(w.get("remote"))
        when["my_voi"] = bool(w.get("my_voi"))
        when["min_salary"] = _num(w.get("min_salary")) or 0
        when["max_years"] = _num(w.get("max_years"))   # None = no condition; 0 = no experience
        when["max_km"] = _num(w.get("max_km"))         # None = no condition; commute from home at most this many km
        when["group"] = str(w.get("group") or "")
        a = r.get("action") if isinstance(r.get("action"), dict) else {}
        action = {"status": a["status"]} if a.get("status") in ACTION_STATUSES else {"starred": 1}
        out.append({"id": rid, "name": str(r.get("name") or rid)[:120], "enabled": r.get("enabled", True) is not False,
                    "when": when, "action": action})
    return out


def normalize_blacklist(bl) -> dict:
    bl = bl if isinstance(bl, dict) else {}
    return {k: _str_list(bl.get(k)) for k in ("titles", "companies", "phrases")}


def normalize_groups(groups) -> list[dict]:
    """[{"name": "Magazyn", "patterns": ["magazyn", "warehouse"]}] – without empty or repeated names."""
    out, seen = [], set()
    for g in groups if isinstance(groups, list) else []:
        if not isinstance(g, dict):
            continue
        name = str(g.get("name") or "").strip()[:60]
        pats = _str_list(g.get("patterns")) or ([name] if name else [])
        if name and name.lower() not in seen:
            seen.add(name.lower())
            out.append({"name": name, "patterns": pats[:30]})
    return out
