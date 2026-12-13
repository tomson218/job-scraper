"""Skill gap report ("Rynek"): which skills the user's offers ask for most often, and which are missing from their CVs.

Offer skills come from fit.offer_skills (board tags + title + technologies read from the offer page during the
liveness check), so the report gets better as more offer pages are checked.
"""
from __future__ import annotations

from collections import Counter

from scraper.cv import fit

MAX_SKILLS = 60
#: how many of the most demanded skills missing from the CVs are listed separately ("learn these first")
MAX_MISSING = 10


def _cv_skills(profiles: list[dict]) -> set[str]:
    return {s.lower() for p in profiles for s in p["skills"]}


def _share(count: int, total: int) -> int:
    return round(100 * count / total) if total else 0


def is_in_cv(skill: str, mine: set[str]) -> bool:
    return skill.lower() in mine


def skill_gaps(offers: list[dict], profiles: list[dict], limit: int = MAX_SKILLS) -> dict:
    """{'offers': N, 'skills': [{'skill', 'count', 'share' (% of offers), 'in_cv'}], 'missing': [...]}.

    `skills`: most demanded first. `missing`: the most demanded skills NOT in the CVs (counted over all skills, not
    only the first `limit`) – what to learn or add to the CV first. `profiles`: one chosen profile or all of them.
    """
    counts = Counter(skill for o in offers for skill in set(fit.offer_skills(o)))
    mine = _cv_skills(profiles)
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0].lower()))

    def row(skill: str, n: int) -> dict:
        return {"skill": skill, "count": n, "share": _share(n, len(offers)), "in_cv": is_in_cv(skill, mine)}

    return {
        "offers": len(offers),
        "skills": [row(skill, n) for skill, n in ranked[:limit]],
        "missing": [row(skill, n) for skill, n in ranked if not is_in_cv(skill, mine)][:MAX_MISSING],
    }


def is_chosen_profile(p: dict, profile_id: str) -> bool:
    return p["id"] == profile_id


def profiles_to_compare(profiles: list[dict], profile_id: str) -> list[dict]:
    """One profile by id, or all of them when the id is empty / unknown."""
    chosen = [p for p in profiles if is_chosen_profile(p, profile_id)]
    return chosen or profiles
