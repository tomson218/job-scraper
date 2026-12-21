"""Voivodeships: recognised from location text (city, county, voivodeship name – PL/EN).

    voivodeships("Kraków, Kielce")            -> ["malopolskie", "swietokrzyskie"]
    voivodeships("powiat jędrzejowski")       -> ["swietokrzyskie"]
    voivodeships("Warsaw, Mazowieckie, Poland") -> ["mazowieckie"]

The city dictionary (regions.py) holds ~600 of the largest cities and county seats. If one is missing,
add it in config.json:  "extra_cities": {"Nagłowice": "swietokrzyskie"}
"""
from __future__ import annotations

import re
from functools import lru_cache

from scraper.parsing.regions import CITIES, POWIAT_OVERRIDES, REGION_NAMES, VOIVODESHIPS
from scraper.parsing.textutil import strip_diacritics


@lru_cache(maxsize=1 << 16)  # the same titles and patterns are compared over and over
def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", strip_diacritics(s)).strip()


@lru_cache(maxsize=1)
def _city_index() -> tuple[dict, list]:
    idx: dict[str, str] = {}
    for voi, txt in CITIES.items():
        for c in txt.split(","):
            c = c.strip()
            if c:
                idx[norm(c)] = voi
    # English / German variants
    idx.update({"cracow": "malopolskie", "krakau": "malopolskie", "breslau": "dolnoslaskie",
                "danzig": "pomorskie", "posen": "wielkopolskie", "kattowitz": "slaskie"})
    names = sorted(idx, key=len, reverse=True)
    return idx, names


def _extra(cfg_extra: dict | None) -> dict:
    return {norm(k): v for k, v in (cfg_extra or {}).items() if v in VOIVODESHIPS}


def _index(extra_cities: dict | None) -> tuple[dict, list[str]]:
    """(place -> voivodeship, places longest first), with the user's extra cities."""
    idx, names = _city_index()
    extra = _extra(extra_cities)
    if not extra:
        return idx, names
    idx = {**idx, **extra}
    return idx, sorted(idx, key=len, reverse=True)


def _cut_names(t: str, pairs, found: list[tuple[int, str]]) -> str:
    """Records every (position, voivodeship) of the names (longest first) and blanks the match out, so
    "Tomaszów Mazowiecki" does not also yield mazowieckie."""
    for name, voi in pairs:
        needle = f" {name} "
        while needle in t:
            pos = t.index(needle)
            found.append((pos, voi))
            t = t[:pos] + " " + "_" * len(name) + " " + t[pos + len(needle):]
    return t


def _cut_counties(t: str, idx: dict, found: list[tuple[int, str]]) -> str:
    """Counties: "powiat jędrzejowski", "pow. kielecki"."""
    for m in re.finditer(r"\bpow(?:iat)?\s+([a-z]+)", t):
        voi = _powiat(m.group(1), idx)
        if voi:
            found.append((m.start(), voi))
        t = t[:m.start()] + "_" * (m.end() - m.start()) + t[m.end():]
    return t


def _region_pairs() -> list[tuple[str, str]]:
    return sorted(((n, v) for v, ns in REGION_NAMES.items() for n in ns), key=lambda p: -len(p[0]))


def _unique_in_order(found: list[tuple[int, str]]) -> list[str]:
    out: list[str] = []
    for _pos, v in sorted(found):
        if v and v not in out:
            out.append(v)
    return out


def voivodeships(text: str, extra_cities: dict | None = None) -> list[str]:
    """Returns the list of voivodeship slugs in order of appearance (no repeats)."""
    if not text:
        return []
    idx, names = _index(extra_cities)
    found: list[tuple[int, str]] = []
    t = " " + norm(text) + " "
    t = _cut_names(t, [(name, idx[name]) for name in names], found)   # 1) cities
    t = _cut_counties(t, idx, found)                                   # 2) counties
    _cut_names(t, _region_pairs(), found)                              # 3) voivodeship / region names
    return _unique_in_order(found)


def _stem_hits(stem: str, idx: dict) -> set[str]:
    return {v for name, v in idx.items() if name.replace(" ", "").startswith(stem)}


def _powiat(adj: str, idx: dict) -> str:
    if adj in POWIAT_OVERRIDES:
        return POWIAT_OVERRIDES[adj]
    stem = re.sub(r"(owski|ewski|inski|ynski|cki|dzki|ski|ny)$", "", adj)
    # "kielecki" -> "kiele" -> "kiel" (Kielce); shorten until there is a unique match
    while len(stem) >= 4:
        hits = _stem_hits(stem, idx)
        if len(hits) == 1:
            return hits.pop()
        if len(hits) > 1:
            return ""
        stem = stem[:-1]
    return ""


_REMOTE = re.compile(r"\b(zdaln\w*|remote|home office|praca z domu|cała polska|cala polska|anywhere|worldwide)\b", re.I)


def looks_like_location(s: str, extra_cities: dict | None = None) -> bool:
    """Whether the text looks like a location (and not e.g. a technology, as happens on solid.jobs)."""
    if not s:
        return False
    if _REMOTE.search(s) or re.search(r"\b(hybryd\w*|hybrid|stacjonarn\w*|on-?site)\b", s, re.I):
        return True
    if norm(s) in ("polska", "poland", "cala polska", "kilka lokalizacji", "wiele lokalizacji"):
        return True
    return bool(voivodeships(s, extra_cities))


def label(slug: str) -> str:
    return VOIVODESHIPS.get(slug, slug)


_NOT_A_PLACE = re.compile(
    r"\b(zdaln\w*|remote|home office|praca z domu|hybryd\w*|hybrid|stacjonarn\w*|on ?site|"
    r"cala polska|polska|poland|pl|kilka lokalizacji|wiele lokalizacji|anywhere|europe|europa|emea|"
    r"praca|work|from|home|z|w|i|or|lub)\b")


def is_abroad(text: str, extra_cities: dict | None = None) -> bool:
    """Whether the location is (only) abroad, e.g. 'Zdalnie, Lisbon' or 'Stockholm Metropolitan Area'.

    Careful: if a voivodeship is recognised or only words like "zdalnie / Polska" remain – it is NOT abroad.
    Unknown Polish places (with Polish characters) are not treated as abroad either.
    """
    if not text or voivodeships(text, extra_cities):
        return False
    if re.search(r"[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]", text):
        return False
    rest = _NOT_A_PLACE.sub(" ", norm(text))
    return bool(re.sub(r"[^a-z]+", "", rest))
