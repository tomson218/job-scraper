"""The "skills" filter of the offer list: offers that ask for at least N of the chosen skills (e.g. 3 of 8).

An offer's skills are the ones the CV match uses (scraper/cv/fit.offer_skills): board tags, the title and the
technologies read from the offer page. Names are compared through the skill dictionary, so "reactjs" and "React"
are one skill.
"""
from __future__ import annotations

from scraper.cv import fit
from scraper.parsing import skills
from scraper.common.predicates import is_present

#: skills the filter takes at most
MAX_SKILLS = 30
#: characters kept per typed skill name
MAX_SKILL_LENGTH = 60


def _skill_name(raw: str) -> str:
    text = str(raw or "").strip()[:MAX_SKILL_LENGTH]
    return skills.canonical(text) or text


def unique_names(raw: list[str]) -> list[str]:
    """Dictionary names, without repeats (case ignored), in the given order."""
    seen: set[str] = set()
    out: list[str] = []
    for name in (_skill_name(r) for r in raw or []):
        if is_present(name) and name.lower() not in seen:
            seen.add(name.lower())
            out.append(name)
    return out


def wanted(raw: list[str]) -> list[str]:
    """The chosen skills: dictionary names, without repeats, at most MAX_SKILLS."""
    return unique_names(raw)[:MAX_SKILLS]


def needed(min_skills: int, chosen: list[str]) -> int:
    """How many of the chosen skills an offer must have: 1 ("any") up to all of them."""
    return max(1, min(min_skills, len(chosen)))


def hits(offer: dict, chosen: list[str]) -> list[str]:
    """The chosen skills the offer asks for, in the order they were chosen."""
    have = {s.lower() for s in fit.offer_skills(offer)}
    return [s for s in chosen if s.lower() in have]


def has_enough(offer: dict, chosen: list[str], count: int) -> bool:
    return len(hits(offer, chosen)) >= count
