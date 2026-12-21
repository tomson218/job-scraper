"""Places of an offer's workplace read from its location text: "Warszawa, Wola, Zdalnie" -> the places to geocode."""
from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache

from scraper.parsing import geo, regions

MAX_PLACES_PER_OFFER = 15     # cities per offer – coordinates are cached, so this is cheap

_POWIAT = re.compile(r"\(\s*pow(?:iat)?\.?\s+([^)]+?)\s*\)", re.I)
_SKIP_PART = re.compile(
    r"^(zdaln\w*( hybrydowo)?|remote|praca zdalna|hybryd\w*|hybrid|stacjonarn\w*|on ?site|home office|"
    r"polska|poland|cala polska|kilka lokalizacji|wiele lokalizacji|\w+ voivodeship|wojewodztwo \w+|"
    r"metropolitan area|area)$")


@dataclass(frozen=True)
class Place:
    """Workplace to geocode: `query` – the most precise description, `city` – the city alone (fallback)."""
    query: str
    city: str


@lru_cache(maxsize=1)
def _city_names() -> dict[str, str]:
    """normalized name -> original name (with Polish characters) – cities from regions.CITIES."""
    return {geo.norm(c.strip()): c.strip() for txt in regions.CITIES.values() for c in txt.split(",") if c.strip()}


def _region_names() -> set[str]:
    return {n for names in regions.REGION_NAMES.values() for n in names}


def _clean(part: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"\(.*?\)", " ", part)).strip(" .-")


def is_skipped_part(part: str) -> bool:
    """Words that are not a place: "Zdalnie", "Polska", a voivodeship name…"""
    n = geo.norm(part)
    return not n or bool(_SKIP_PART.match(n)) or n in _region_names()


def city_of(part: str, extra_cities: dict | None = None) -> str:
    """Name of the city contained in a location fragment (with Polish characters) or ''."""
    names = {**_city_names(), **{geo.norm(k): k for k in (extra_cities or {})}}
    n = f" {geo.norm(part)} "
    found = [name for name in names if f" {name} " in n]
    return names[max(found, key=len)] if found else ""


def _raw_parts(location: str) -> list[str]:
    return [_clean(x) for x in re.split(r"[,;|/]", location or "")]


def is_place_part(part: str) -> bool:
    return bool(part) and not is_skipped_part(part)


def _parts(location: str) -> list[str]:
    return [p for p in _raw_parts(location) if is_place_part(p)]


def _unknown_town_places(location: str, parts: list[str]) -> list[Place]:
    """A small town missing from the dictionary – with its county when the offer gives it: "Oksa, powiat jędrzejowski"."""
    powiat = _POWIAT.search(location or "")
    suffix = f", powiat {powiat.group(1)}" if powiat else ""
    return [Place(f"{p}{suffix}", p) for p in parts[:3]]


def _with_part(out: list[Place], pending: list[str], part: str, city: str) -> list[str]:
    """Adds one fragment to `out`; returns the fragments still waiting for a city (e.g. a street before it)."""
    if city:
        out.append(Place(", ".join([*pending, part]), city))
        return []
    if out:
        last = out[-1]
        out[-1] = Place(f"{part}, {last.query}", last.city)
        return pending
    pending.append(part)
    return pending


def places(location: str, extra_cities: dict | None = None) -> list[Place]:
    """'Warszawa, Wola, Zdalnie, Kraków' -> [Place('Wola, Warszawa', 'Warszawa'), Place('Kraków', 'Kraków')].

    Fragments that are not a city (district, street) are attached to the neighbouring city – a more precise address.
    When no city is recognized, the fragments themselves are queried (a small town missing from the dictionary).
    """
    parts = _parts(location)
    cities = [city_of(p, extra_cities) for p in parts]
    if not any(cities):
        return _unknown_town_places(location, parts)
    out: list[Place] = []
    pending: list[str] = []
    for part, city in zip(parts, cities):
        pending = _with_part(out, pending, part, city)
    unique = list(dict.fromkeys(out))
    return unique[:MAX_PLACES_PER_OFFER]
