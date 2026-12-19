"""Driving distance and time from home (Jędrzejów by default) to the workplace of an offer.

    place coordinates  – Nominatim (OpenStreetMap), as precise as possible: "Wola, Warszawa", then the city alone
    route (km, minutes) – OSRM (router.project-osrm.org), one "table" request for many places at once

Both services are public and free but rate-limited (Nominatim: 1 request per second), so everything is cached
in the database (tables geocache / routecache) – the same place is asked only once.
An offer with several cities gets the route to the NEAREST one. Remote-only / abroad-only offers get no route.
"""
from __future__ import annotations

import re
import time
from dataclasses import dataclass
from functools import lru_cache
from typing import Callable

import requests

from scraper.storage import db
from scraper.parsing import geo

NOMINATIM = "https://nominatim.openstreetmap.org/search"
OSRM_TABLE = "https://router.project-osrm.org/table/v1/driving/"
#: generic application id (required by Nominatim) – no personal data
USER_AGENT = "job-offers-panel/1.0 (local job search tool)"
GEOCODE_DELAY = 1.1          # seconds between Nominatim requests (limit 1/s)
OSRM_BATCH = 80              # places per OSRM request
MAX_PLACES_PER_OFFER = 15     # cities per offer – coordinates are cached, so this is cheap
DEFAULT_HOME = "Jędrzejów"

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


@dataclass(frozen=True)
class Point:
    lat: float
    lon: float

    @property
    def key(self) -> str:
        return f"{self.lat:.4f},{self.lon:.4f}"


# ----------------------------------------------------------------- parsing the offer location
@lru_cache(maxsize=1)
def _city_names() -> dict[str, str]:
    """normalized name -> original name (with Polish characters) – cities from geo._CITIES."""
    return {geo.norm(c.strip()): c.strip() for txt in geo._CITIES.values() for c in txt.split(",") if c.strip()}


def _region_names() -> set[str]:
    return {n for names in geo._REGION_NAMES.values() for n in names}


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


# ----------------------------------------------------------------- database cache
def _cached_point(query: str) -> tuple[bool, Point | None]:
    """(is it cached, point or None = searched and not found)."""
    with db.connect() as con:
        r = con.execute("SELECT lat, lon, found FROM geocache WHERE query=?", (geo.norm(query),)).fetchone()
    if r is None:
        return False, None
    return True, Point(r["lat"], r["lon"]) if r["found"] else None


def _save_point(query: str, point: Point | None) -> None:
    with db._lock, db.connect() as con:
        con.execute("INSERT OR REPLACE INTO geocache(query, lat, lon, found, ts) VALUES (?,?,?,?,?)",
                    (geo.norm(query), point.lat if point else None, point.lon if point else None,
                     int(point is not None), db.now()))


def _cached_route(home: Point, dest: Point) -> tuple[float, float] | None:
    with db.connect() as con:
        r = con.execute("SELECT km, minutes FROM routecache WHERE key=?", (f"{home.key}>{dest.key}",)).fetchone()
    return (r["km"], r["minutes"]) if r else None


def _save_route(home: Point, dest: Point, km: float, minutes: float) -> None:
    with db._lock, db.connect() as con:
        con.execute("INSERT OR REPLACE INTO routecache(key, km, minutes, ts) VALUES (?,?,?,?)",
                    (f"{home.key}>{dest.key}", km, minutes, db.now()))


# ----------------------------------------------------------------- services (HTTP session injected by the caller)
class Geocoder:
    """Nominatim with a database cache and a pause between requests."""

    def __init__(self, session: requests.Session, sleep: Callable[[float], None] = time.sleep):
        self.session = session
        self.sleep = sleep
        self._last = 0.0

    def point(self, query: str) -> Point | None:
        hit, point = _cached_point(query)
        if hit:
            return point
        wait = GEOCODE_DELAY - (time.monotonic() - self._last)
        if wait > 0:
            self.sleep(wait)
        self._last = time.monotonic()
        r = self.session.get(NOMINATIM, params={"q": query, "format": "json", "limit": 1, "countrycodes": "pl"},
                             timeout=20)
        r.raise_for_status()
        rows = r.json()
        point = Point(float(rows[0]["lat"]), float(rows[0]["lon"])) if rows else None
        _save_point(query, point)
        return point

    def place(self, place: Place) -> Point | None:
        """First the precise address (district / street + city), then the city alone."""
        point = self.point(place.query)
        if point is None and place.query != place.city:
            point = self.point(place.city)
        return point


def _split_cached(home: Point, dests: list[Point]) -> tuple[dict[str, tuple[float, float]], list[Point]]:
    """(routes found in the cache, places still to ask OSRM about)."""
    out: dict[str, tuple[float, float]] = {}
    missing: list[Point] = []
    for d in dict.fromkeys(dests):
        cached = _cached_route(home, d)
        if cached:
            out[d.key] = cached
        else:
            missing.append(d)
    return out, missing


def is_route_found(dist: float | None, dur: float | None) -> bool:
    return dist is not None and dur is not None


def _ask_osrm(session: requests.Session, home: Point, batch: list[Point], out: dict[str, tuple[float, float]]) -> None:
    coords = ";".join(f"{p.lon},{p.lat}" for p in [home, *batch])
    r = session.get(OSRM_TABLE + coords, params={"sources": "0", "annotations": "distance,duration"}, timeout=30)
    r.raise_for_status()
    data = r.json()
    for p, dist, dur in zip(batch, data["distances"][0][1:], data["durations"][0][1:]):
        if not is_route_found(dist, dur):
            continue
        km, minutes = round(dist / 1000, 1), round(dur / 60)
        _save_route(home, p, km, minutes)
        out[p.key] = (km, minutes)


def routes(session: requests.Session, home: Point, dests: list[Point]) -> dict[str, tuple[float, float]]:
    """{point key: (km, minutes)} – from the cache, missing ones from OSRM (table: from home to many places at once)."""
    out, missing = _split_cached(home, dests)
    for i in range(0, len(missing), OSRM_BATCH):
        _ask_osrm(session, home, missing[i:i + OSRM_BATCH], out)
    return out


def home_point(cfg: dict, geocoder: Geocoder) -> Point | None:
    """Start point from the settings: coordinates, or the geocoded name when they are missing (Jędrzejów by default)."""
    home = cfg.get("home") or {}
    if home.get("lat") is not None and home.get("lon") is not None:
        return Point(float(home["lat"]), float(home["lon"]))
    return geocoder.point(home.get("name") or DEFAULT_HOME)


def new_session() -> requests.Session:
    s = requests.Session()
    s.headers.update({"User-Agent": USER_AGENT, "Accept-Language": "pl"})
    return s


# ----------------------------------------------------------------- background job
def _nearest(points: list[tuple[Place, Point]], found: dict[str, tuple[float, float]]):
    options = [(found[pt.key], place) for place, pt in points if pt.key in found]
    return min(options, key=lambda x: x[0][0]) if options else None


def _home(cfg: dict, geocoder: Geocoder, log: Callable[[str], None]) -> Point | None:
    """The start point, or None (logged) when OpenStreetMap is unreachable or does not know the place."""
    try:
        home = home_point(cfg, geocoder)
    except requests.RequestException as e:
        log(f"Commute: no connection to OpenStreetMap ({type(e).__name__}) – will try next time")
        return None
    if home is None:
        log(f"Commute: starting place \"{(cfg.get('home') or {}).get('name')}\" not found – fix it in Settings")
    return home


def _locate(located: dict[str, list[tuple[Place, Point]]], offers: list[dict], geocoder: Geocoder, extra: dict,
            should_stop: Callable[[], bool]) -> None:
    """Fills `located` offer by offer (what is done stays there when the network fails half-way)."""
    for o in offers:
        if should_stop():
            break
        located[o["uid"]] = [(p, pt) for p in places(o["location"], extra) if (pt := geocoder.place(p))]


def _all_points(located: dict[str, list[tuple[Place, Point]]]) -> list[Point]:
    return [pt for pts in located.values() for _, pt in pts]


def _without_points(located: dict[str, list[tuple[Place, Point]]]) -> dict[str, list[tuple[Place, Point]]]:
    """Offers with no place to route to – the only ones still final when the routes could not be fetched."""
    return {uid: pts for uid, pts in located.items() if not pts}


def _located_routes(session: requests.Session, geocoder: Geocoder, home: Point, offers: list[dict], extra: dict,
                    should_stop: Callable[[], bool], log: Callable[[str], None], stats: dict):
    """(places of every offer, {point key: (km, minutes)})."""
    located: dict[str, list[tuple[Place, Point]]] = {}
    try:
        _locate(located, offers, geocoder, extra, should_stop)
        return located, routes(session, home, _all_points(located))
    except requests.RequestException as e:
        log(f"Commute: interrupted – {type(e).__name__} (the rest next time)")
        stats["errors"] += 1
        return _without_points(located), {}


def _route_of(best) -> tuple[float | None, float | None, str]:
    return (best[0][0], best[0][1], best[1].query) if best else (None, None, "")


def _save_routes(user_id: int, home: Point, located: dict[str, list[tuple[Place, Point]]],
                 found: dict[str, tuple[float, float]], stats: dict) -> None:
    for uid, pts in located.items():
        best = _nearest(pts, found)
        km, minutes, label = _route_of(best)
        db.save_travel(user_id, uid, home.key, km, minutes, label)
        stats["checked"] += 1
        stats["with_route"] += int(best is not None)


def run(cfg: dict, user_id: int, log: Callable[[str], None], should_stop: Callable[[], bool],
        uids: list[str] | None = None, session: requests.Session | None = None,
        sleep: Callable[[float], None] = time.sleep) -> dict:
    """Computes `user_id`'s route (from the home in their `cfg`) for offers without a result. Returns statistics."""
    tc = cfg.get("travel") or {}
    session = session or new_session()
    geocoder = Geocoder(session, sleep)
    stats = {"checked": 0, "with_route": 0, "errors": 0}
    home = _home(cfg, geocoder, log)
    if home is None:
        return {**stats, "errors": 1}
    offers = db.offers_for_travel(user_id, home.key, int(tc.get("max_per_run", 500)), uids)
    if not offers:
        log("Commute: everything computed")
        return stats
    log(f"Commute: computing for {len(offers)} offers…")
    located, found = _located_routes(session, geocoder, home, offers, cfg.get("extra_cities") or {}, should_stop,
                                     log, stats)
    _save_routes(user_id, home, located, found, stats)
    log(f"Commute: computed {stats['checked']} offers ({stats['with_route']} with a route)")
    return stats
