"""Job titles of a CV profile ("roles", matched against the offer title): cleaning and the checkbox options.

The panel picks roles with checkboxes (the search phrases plus the titles already in the profiles) and lets the
user add their own. Whatever is sent, the backend keeps a tidy list: single spaces, no stray separators, one copy
of each title (case and Polish characters ignored), a length limit per title and a limit of titles per profile.
"""
from __future__ import annotations

import re

from scraper.parsing import geo
from scraper.settings.config import keyword_label
from scraper.common.predicates import is_present

#: titles kept per CV profile
MAX_ROLES = 40
#: characters kept per title
MAX_ROLE_LENGTH = 80
#: characters trimmed from both ends of a title (left over from pasted lists: "Data Engineer," "- Analyst")
_EDGE_JUNK = " \t,;|/-–•*"


def clean_role(raw: object) -> str:
    """One title tidied: whitespace collapsed, list separators trimmed from the ends, cut to MAX_ROLE_LENGTH."""
    text = re.sub(r"\s+", " ", str(raw or "")).strip(_EDGE_JUNK)
    return text[:MAX_ROLE_LENGTH].strip()


def role_key(role: str) -> str:
    """Comparison key: "Analityk Danych" and "analityk danych" are the same title."""
    return geo.norm(role)


def _unique(roles: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for role in roles:
        key = role_key(role)
        if is_present(key) and key not in seen:
            seen.add(key)
            out.append(role)
    return out


def normalize_roles(raw: object) -> list[str]:
    """Titles of one profile: cleaned, without repeats (the first spelling wins), at most MAX_ROLES."""
    items = raw if isinstance(raw, list) else []
    return _unique([clean_role(r) for r in items])[:MAX_ROLES]


def _profile_roles(profiles: list[dict]) -> list[str]:
    return [clean_role(r) for p in profiles or [] for r in p.get("roles") or []]


def role_options(keywords: list[str], profiles: list[dict]) -> list[str]:
    """Titles offered as checkboxes: the first variant of every search phrase, then the titles of the profiles."""
    from_phrases = [clean_role(keyword_label(k)) for k in keywords or []]
    return _unique(from_phrases + _profile_roles(profiles))
