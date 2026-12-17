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


def normalize_profiles(raw) -> list[dict]:
    out = []
    for i, p in enumerate((raw or [])[:MAX_PROFILES]):
        if not isinstance(p, dict):
            continue
        name = str(p.get("name") or "").strip() or f"CV {i + 1}"
        prof_skills = []
        for s in p.get("skills") or []:
            s = str(s).strip()
            if s:
                c = skills.canonical(s) or s
                if c not in prof_skills:
                    prof_skills.append(c)
        roles = cv_roles.normalize_roles(p.get("roles"))
        try:
            years = max(0.0, float(p.get("years") or 0))
        except (TypeError, ValueError):
            years = 0.0
        level = p.get("level") if p.get("level") in LEVEL_RANK else "junior"
        pid = str(p.get("id") or "").strip() or f"cv{i + 1}"
        out.append({"id": pid, "name": name, "skills": prof_skills, "roles": roles, "years": years, "level": level})
    # unique id
    seen = set()
    for i, p in enumerate(out):
        while p["id"] in seen:
            p["id"] += f"_{i}"
        seen.add(p["id"])
    return out


def offer_skills(o: dict) -> list[str]:
    tags = [t for t in (o.get("tags") or "").split(", ") if t]
    found = skills.from_tags(tags)
    for s in skills.extract(o.get("title") or ""):
        if s not in found:
            found.append(s)
    for s in (o.get("page_skills") or "").split(", "):
        if s and s not in found:
            found.append(s)
    return found


def score(o: dict, p: dict) -> dict:
    mine = {s.lower() for s in p["skills"]}
    have = offer_skills(o)
    parts: dict[str, float] = {}
    matched = [s for s in have if s.lower() in mine]
    missing = [s for s in have if s.lower() not in mine]
    if have:
        coverage = len(matched) / len(have)
        parts["skills"] = 0.5 * coverage + 0.5 * min(1.0, len(matched) / 3)

    title = o.get("title") or ""
    if p["roles"]:
        if match_keywords(title, p["roles"]):
            parts["role"] = 1.0
        elif any(s.lower() in mine for s in skills.extract(title)):
            parts["role"] = 0.6          # e.g. "Python Developer" for a profile with Python
        else:
            parts["role"] = 0.0

    lvl = o.get("level") or detect_level(title)
    my = LEVEL_RANK[p["level"]]
    if lvl in LEVEL_RANK:
        diff = LEVEL_RANK[lvl] - my
        parts["level"] = 1.0 if diff <= 0 else 0.35 if diff == 1 else 0.0
    else:
        parts["level"] = 0.7

    req = o.get("req_years")
    if req is not None:
        gap = float(req) - p["years"]
        parts["years"] = 1.0 if gap <= 0 else max(0.0, 1 - gap / 3)

    wsum = sum(WEIGHTS[k] for k in parts)
    value = round(100 * sum(WEIGHTS[k] * v for k, v in parts.items()) / wsum) if wsum else 0
    if not have and parts.get("role", 0) == 0:
        value = min(value, 35)           # nothing about technologies and the title does not match -> do not pretend there is a match
    return {
        "score": value, "profile": p["id"], "profile_name": p["name"],
        "matched": matched[:10], "missing": missing[:8],
        "level": lvl or "", "req_years": req, "parts": {k: round(v, 2) for k, v in parts.items()},
    }


def ranked(o: dict, profiles: list[dict]) -> list[dict]:
    """All CV profiles from the best match for the offer (for choosing the CV when applying)."""
    return sorted((score(o, p) for p in profiles), key=lambda r: -r["score"])


def best(o: dict, profiles: list[dict], which: str = "best") -> dict | None:
    if not profiles:
        return None
    if which and which != "best":
        p = next((x for x in profiles if x["id"] == which), None)
        return score(o, p) if p else None
    return max((score(o, p) for p in profiles), key=lambda r: r["score"])


def extract_from_cv_text(text: str) -> dict:
    """Pasted CV content -> skills from the dictionary (to quickly fill in a profile)."""
    return {"skills": skills.extract(text or "")}
