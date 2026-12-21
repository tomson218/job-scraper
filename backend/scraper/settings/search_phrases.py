"""The search phrases of a fetch: the user's own phrases plus the roles and skills picked in Settings → Search.

A phrase is "<searched>|<variant>|..." – the first part goes to the job board searches, every part matches offers.

* a picked role (a category or subcategory key) is searched in English AND Polish: "Data Analyst|Analityk danych|…"
  and "Analityk danych|Data Analyst|…", so offers written in either language are found; a whole category also
  matches the titles of all its subcategories;
* a picked skill is searched by its name and matches its spellings: "React|react.js|reactjs".

The picks are stored as keys ("search_roles", "search_skills"), so better titles reach old settings by themselves.
"""
from __future__ import annotations

from scraper.parsing import categories, role_names, skills
from scraper.parsing.category_table import CATEGORIES, OTHER

ROLES_KEY = "search_roles"
SKILLS_KEY = "search_skills"
MAX_PICKS = 60


def is_pickable_role(key: object) -> bool:
    return isinstance(key, str) and key != OTHER and categories.is_known(key)


def is_known_skill(name: object) -> bool:
    return isinstance(name, str) and name in skills.SKILLS


def known_roles(values: list) -> list[str]:
    """Settings check: known category / subcategory keys, each once."""
    return list(dict.fromkeys(v for v in values if is_pickable_role(v)))[:MAX_PICKS]


def known_skills(values: list) -> list[str]:
    """Settings check: skills of the dictionary (scraper/parsing/skills.py), each once."""
    return list(dict.fromkeys(v for v in values if is_known_skill(v)))[:MAX_PICKS]


def _sub_titles(key: str) -> tuple[str, ...]:
    """A whole category also matches the titles of its subcategories."""
    subs = next((c.subcategories for c in CATEGORIES if c.key == key), ())
    return tuple(t for s in subs for t in role_names.all_titles(s.key))


def _phrase(searched: str, variants: tuple[str, ...]) -> str:
    return "|".join(dict.fromkeys((searched, *variants)))


def role_phrases(key: str) -> list[str]:
    """One phrase per language, each searched by that language's first title."""
    titles = role_names.all_titles(key) + _sub_titles(key)
    searched = [names[0] for names in (role_names.english(key), role_names.polish(key)) if names]
    return [_phrase(first, titles) for first in dict.fromkeys(searched)]


def skill_phrase(name: str) -> str:
    """Spellings marked "=" match only a whole tag – they are not search variants."""
    spellings = tuple(v for v in skills.SKILLS[name] if not v.startswith("=") and v != name.lower())
    return _phrase(name, spellings)


def _searched(phrase: str) -> str:
    return phrase.split("|", 1)[0].strip().lower()


def picked_phrases(cfg: dict) -> list[str]:
    roles = [p for key in known_roles(cfg.get(ROLES_KEY) or []) for p in role_phrases(key)]
    return roles + [skill_phrase(name) for name in known_skills(cfg.get(SKILLS_KEY) or [])]


def phrases(cfg: dict) -> list[str]:
    """Own phrases first; a picked role or skill searched the same way as an own phrase is left out."""
    out: dict[str, str] = {}
    for phrase in [*(cfg.get("keywords") or []), *picked_phrases(cfg)]:
        out.setdefault(_searched(phrase), phrase)
    return list(out.values())


def with_phrases(cfg: dict) -> dict:
    """The settings of a fetch: `keywords` holds every search phrase (own + picked)."""
    return {**cfg, "keywords": phrases(cfg)}
