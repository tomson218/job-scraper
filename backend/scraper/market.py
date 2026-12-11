"""Skill gap report ("Rynek"): which skills the user's offers ask for most often, and which are missing from their CVs.

Offer skills come from fit.offer_skills (board tags + title + technologies read from the offer page during the
liveness check), so the report gets better as more offer pages are checked.
"""
from __future__ import annotations

from collections import Counter

from . import fit

MAX_SKILLS = 60


def _cv_skills(profiles: list[dict]) -> set[str]:
    return {s.lower() for p in profiles for s in p["skills"]}


def _share(count: int, total: int) -> int:
    return round(100 * count / total) if total else 0


def skill_gaps(offers: list[dict], profiles: list[dict], limit: int = MAX_SKILLS) -> dict:
    """{'offers': N, 'skills': [{'skill', 'count', 'share' (% of offers), 'in_cv'}]} – most demanded first.

    `profiles` are the CV profiles compared against (one chosen profile or all of them).
    """
    counts = Counter(skill for o in offers for skill in set(fit.offer_skills(o)))
    mine = _cv_skills(profiles)
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0].lower()))[:limit]
    return {
        "offers": len(offers),
        "skills": [{"skill": skill, "count": n, "share": _share(n, len(offers)), "in_cv": skill.lower() in mine}
                   for skill, n in ranked],
    }


def is_chosen_profile(p: dict, profile_id: str) -> bool:
    return p["id"] == profile_id


def profiles_to_compare(profiles: list[dict], profile_id: str) -> list[dict]:
    """One profile by id, or all of them when the id is empty / unknown."""
    chosen = [p for p in profiles if is_chosen_profile(p, profile_id)]
    return chosen or profiles
