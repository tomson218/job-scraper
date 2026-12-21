"""Job categories and subcategories (like the specialisations of pracuj.pl and justjoin.it), read from the job title.

Every offer gets one category and, when the title (or the board's technology tags) says it, one subcategory, e.g.
"Python Developer" -> Backend › Python, "Magazynier" -> Warehouse & logistics › Warehouse worker.

The categories (category_table.py) are checked in the order of `CATEGORIES` – the more specific roles first, so "Data Engineer (Python)" is
Data & BI, not Backend, and "Fullstack Developer (React)" is Fullstack, not Frontend. Within a category:

1. a subcategory whose own `patterns` are in the title wins ("python" -> Backend › Python);
2. otherwise the category's `patterns` ("backend", "fullstack") give the category, and its subcategory is the first
   whose `tech` words are in the title or the tags ("Fullstack Developer (Node.js)" -> Fullstack › JavaScript).

A pattern is a phrase matched as whole words, case- and diacritics-insensitive; "*" at its end matches the start of a
word ("magazyn*" matches "Magazynier"). Offers that match nothing are in `OTHER`.
"""
from __future__ import annotations

import re
from functools import lru_cache

from scraper.parsing import role_names
from scraper.parsing.category_table import CATEGORIES, OTHER, SEPARATOR, Category, Subcategory
from scraper.parsing.textutil import strip_diacritics


_BY_KEY: dict[str, Category | Subcategory] = {
    **{c.key: c for c in CATEGORIES}, **{s.key: s for c in CATEGORIES for s in c.subcategories}}


def _plain(text: str) -> str:
    """Lowercase, without Polish characters; keeps the characters of tech names (c#, c++, .net, node.js)."""
    text = re.sub(r"\.(?![a-z0-9])", " ", strip_diacritics(text))  # a full stop, not the dot of ".net" / "node.js"
    return " " + re.sub(r"[^a-z0-9#+.]+", " ", text).strip() + " "


@lru_cache(maxsize=None)
def _regex(pattern: str) -> re.Pattern:
    """Whole words; a final "*" = the start of a word. "/" counts as a space ("UX/UI" = "ux ui", "C/C++")."""
    is_prefix = pattern.endswith("*")
    body = re.escape(_plain(pattern.rstrip("*")).strip())
    tail = "" if is_prefix else r"(?![a-z0-9#+])"
    return re.compile(rf"(?<![a-z0-9]){body}{tail}")


@lru_cache(maxsize=None)
def _any_regex(patterns: tuple[str, ...]) -> re.Pattern | None:
    """One regex for a whole list of phrases (one scan of the title instead of one per phrase); None = no phrases."""
    return re.compile("|".join(_regex(p).pattern for p in patterns)) if patterns else None


def _has_any(text: str, patterns: tuple[str, ...]) -> bool:
    found = _any_regex(patterns)
    return found is not None and found.search(text) is not None


def _tech_sub(category: Category, text: str, tags: str) -> str | None:
    """The first subcategory whose technologies (or own phrases) are in the title, else in the tags."""
    for source in (text, tags):
        found = next((s.key for s in category.subcategories if _has_any(source, s.tech + s.patterns)), None)
        if found:
            return found
    return None


def _with_titles(key: str, patterns: tuple[str, ...]) -> tuple[str, ...]:
    """A category's / subcategory's phrases plus its English and Polish job titles (role_names.py)."""
    return patterns + role_names.all_titles(key)


#: key -> the phrases that alone put an offer there (own patterns + job titles), built once
_OWN: dict[str, tuple[str, ...]] = {
    **{c.key: _with_titles(c.key, c.patterns) for c in CATEGORIES},
    **{s.key: _with_titles(s.key, s.patterns) for c in CATEGORIES for s in c.subcategories}}


def _in_category(category: Category, text: str, tags: str) -> tuple[str, str | None] | None:
    own = next((s.key for s in category.subcategories if _has_any(text, _OWN[s.key])), None)
    if own:
        return category.key, own
    if _has_any(text, _OWN[category.key]):
        return category.key, _tech_sub(category, text, tags)
    return None


def classify(title: str, tags: str | list[str] = "") -> tuple[str, str | None]:
    """(category key, subcategory key or None) of an offer – ("other", None) when the title says nothing."""
    text = _plain(title)
    tag_text = _plain(" ".join(tags) if isinstance(tags, list) else tags or "")
    for category in CATEGORIES:
        found = _in_category(category, text, tag_text)
        if found:
            return found
    return OTHER, None


def columns(title: str, tags: str | list[str] = "") -> dict[str, str | None]:
    """The `category` / `subcategory` columns of an offer with this title and tags (every write path uses this)."""
    category, subcategory = classify(title or "", tags or "")
    return {"category": category, "subcategory": subcategory}


def category_of(key: str) -> str:
    """"backend.python" -> "backend"; a category key stays as it is."""
    return key.split(SEPARATOR, 1)[0]


def is_known(key: str) -> bool:
    return key in _BY_KEY or key == OTHER


def name_of(key: str | None) -> str:
    if not key:
        return ""
    found = _BY_KEY.get(key)
    return found.name if found else "Other"


def tree() -> list[dict]:
    """The categories with their subcategories, in display order, "Other" last (for the panel and the rules)."""
    out = [{**_node(c), "subcategories": [_node(s) for s in c.subcategories]} for c in CATEGORIES]
    return [*out, {"key": OTHER, "name": "Other", "titles": [], "subcategories": []}]


def _node(item: Category | Subcategory) -> dict:
    """key, name and the English / Polish job titles a picked role searches for."""
    return {"key": item.key, "name": item.name, "titles": list(role_names.all_titles(item.key))}


def _is_subcategory(key: str) -> bool:
    return SEPARATOR in key


def _is_covered(key: str, whole: set[str]) -> bool:
    """A subcategory of a category chosen as a whole."""
    return _is_subcategory(key) and category_of(key) in whole


def _known(chosen: list[str]) -> list[str]:
    return [k for k in dict.fromkeys(chosen) if is_known(k)]


def keys_in(chosen: list[str]) -> list[str]:
    """Known keys only, without a subcategory whose category is chosen as a whole (it adds nothing)."""
    known = _known(chosen)
    whole = {k for k in known if not _is_subcategory(k)}
    return [k for k in known if not _is_covered(k, whole)]


def matches(category: str, subcategory: str | None, chosen: list[str]) -> bool:
    """Whether an offer of (category, subcategory) is in any of the chosen categories / subcategories."""
    return category in chosen or subcategory in chosen
