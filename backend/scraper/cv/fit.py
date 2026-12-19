"""Matching an offer to a CV profile (0–100) with an explanation.

Components (only those with data are counted – the rest does not lower the score):
  technologies  50%  – how many of the offer's technologies are in your CV (board tags + title + offer content
                       fetched during the liveness check)
  position      25%  – whether the title matches the positions in the profile (e.g. "Data Engineer")
  level         15%  – the offer's junior/mid/senior vs your level
  years         10%  – required years of experience (from the offer content) vs yours
"""
from __future__ import annotations

from scraper.cv import roles as cv_roles
from scraper.parsing import skills
from scraper.parsing.detect import match_keywords, detect_level

LEVEL_RANK = {"junior": 1, "mid": 2, "senior": 3}
WEIGHTS = {"skills": 0.5, "role": 0.25, "level": 0.15, "years": 0.10}
MAX_PROFILES = 20


def _clean_texts(values) -> list[str]:
    return [text for text in (str(v).strip() for v in values) if text]


def _profile_skills(raw) -> list[str]:
    """Skills under their dictionary names, each once."""
    out: list[str] = []
    for s in _clean_texts(raw or []):
        c = skills.canonical(s) or s
        if c not in out:
            out.append(c)
    return out


def _years(value) -> float:
    try:
        return max(0.0, float(value or 0))
    except (TypeError, ValueError):
        return 0.0


def _level(value) -> str:
    return value if value in LEVEL_RANK else "junior"


def _profile(p: dict, i: int) -> dict:
    name = str(p.get("name") or "").strip() or f"CV {i + 1}"
    prof_skills = _profile_skills(p.get("skills"))
    roles = cv_roles.normalize_roles(p.get("roles"))
    years = _years(p.get("years"))
    level = _level(p.get("level"))
    pid = str(p.get("id") or "").strip() or f"cv{i + 1}"
    return {"id": pid, "name": name, "skills": prof_skills, "roles": roles, "years": years, "level": level}


def _make_ids_unique(profiles: list[dict]) -> None:
    seen: set[str] = set()
    for i, p in enumerate(profiles):
        while p["id"] in seen:
            p["id"] += f"_{i}"
        seen.add(p["id"])


def normalize_profiles(raw) -> list[dict]:
    out = [_profile(p, i) for i, p in enumerate((raw or [])[:MAX_PROFILES]) if isinstance(p, dict)]
    _make_ids_unique(out)
    return out


def _add_new(found: list[str], values) -> None:
    for s in values:
        if s not in found:
            found.append(s)


def _comma_list(text: str | None) -> list[str]:
    """'Python, SQL' -> ['Python', 'SQL']."""
    return [s for s in (text or "").split(", ") if s]


def offer_skills(o: dict) -> list[str]:
    found = skills.from_tags(_comma_list(o.get("tags")))
    _add_new(found, skills.extract(o.get("title") or ""))
    _add_new(found, _comma_list(o.get("page_skills")))
    return found


def _lower_set(values: list[str]) -> set[str]:
    return {s.lower() for s in values}


def _split_skills(have: list[str], mine: set[str]) -> tuple[list[str], list[str]]:
    """(the offer's skills you have, the ones you do not)."""
    return [s for s in have if s.lower() in mine], [s for s in have if s.lower() not in mine]


def _skills_part(have: list[str], matched: list[str]) -> float:
    return 0.5 * (len(matched) / len(have)) + 0.5 * min(1.0, len(matched) / 3)


def _role_part(title: str, roles: list[str], mine: set[str]) -> float:
    if match_keywords(title, roles):
        return 1.0
    if any(s.lower() in mine for s in skills.extract(title)):
        return 0.6          # e.g. "Python Developer" for a profile with Python
    return 0.0


def _level_part(offer_level: str, my_level: str) -> float:
    if offer_level not in LEVEL_RANK:
        return 0.7
    diff = LEVEL_RANK[offer_level] - LEVEL_RANK[my_level]
    if diff <= 0:
        return 1.0
    return 0.35 if diff == 1 else 0.0


def _years_part(required, years: float) -> float:
    gap = float(required) - years
    return 1.0 if gap <= 0 else max(0.0, 1 - gap / 3)


def _offer_level(o: dict) -> str:
    return o.get("level") or detect_level(o.get("title") or "")


def _parts(o: dict, p: dict, have: list[str], matched: list[str], mine: set[str]) -> dict[str, float]:
    """The components that have data (the rest does not lower the score)."""
    parts: dict[str, float] = {}
    if have:
        parts["skills"] = _skills_part(have, matched)
    if p["roles"]:
        parts["role"] = _role_part(o.get("title") or "", p["roles"], mine)
    parts["level"] = _level_part(_offer_level(o), p["level"])
    if o.get("req_years") is not None:
        parts["years"] = _years_part(o["req_years"], p["years"])
    return parts


def _weighted(parts: dict[str, float]) -> int:
    wsum = sum(WEIGHTS[k] for k in parts)
    return round(100 * sum(WEIGHTS[k] * v for k, v in parts.items()) / wsum) if wsum else 0


def is_unfounded(have: list[str], parts: dict[str, float]) -> bool:
    """Nothing about technologies and the title does not match -> do not pretend there is a match."""
    return not have and parts.get("role", 0) == 0


def _rounded(parts: dict[str, float]) -> dict[str, float]:
    return {k: round(v, 2) for k, v in parts.items()}


def score(o: dict, p: dict) -> dict:
    mine = _lower_set(p["skills"])
    have = offer_skills(o)
    matched, missing = _split_skills(have, mine)
    parts = _parts(o, p, have, matched, mine)
    value = min(_weighted(parts), 35) if is_unfounded(have, parts) else _weighted(parts)
    return {
        "score": value, "profile": p["id"], "profile_name": p["name"],
        "matched": matched[:10], "missing": missing[:8],
        "level": _offer_level(o), "req_years": o.get("req_years"), "parts": _rounded(parts),
    }


def ranked(o: dict, profiles: list[dict]) -> list[dict]:
    """All CV profiles from the best match for the offer (for choosing the CV when applying)."""
    return sorted((score(o, p) for p in profiles), key=lambda r: -r["score"])


def is_named_profile(which: str) -> bool:
    return bool(which) and which != "best"


def _profile_by_id(profiles: list[dict], profile_id: str) -> dict | None:
    return next((x for x in profiles if x["id"] == profile_id), None)


def best(o: dict, profiles: list[dict], which: str = "best") -> dict | None:
    if not profiles:
        return None
    if is_named_profile(which):
        p = _profile_by_id(profiles, which)
        return score(o, p) if p else None
    return max((score(o, p) for p in profiles), key=lambda r: r["score"])


def extract_from_cv_text(text: str) -> dict:
    """Pasted CV content -> skills from the dictionary (to quickly fill in a profile)."""
    return {"skills": skills.extract(text or "")}
