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


def places(location: str, extra_cities: dict | None = None) -> list[Place]:
    """'Warszawa, Wola, Zdalnie, Kraków' -> [Place('Wola, Warszawa', 'Warszawa'), Place('Kraków', 'Kraków')].

    Fragments that are not a city (district, street) are attached to the neighbouring city – a more precise address.
    When no city is recognized, the fragments themselves are queried (a small town missing from the dictionary).
    """
    powiat = _POWIAT.search(location or "")
    parts = [p for p in (_clean(x) for x in re.split(r"[,;|/]", location or "")) if p and not is_skipped_part(p)]
    cities = [city_of(p, extra_cities) for p in parts]
    if not any(cities):
        # a small town missing from the dictionary – with its county when the offer gives it: "Oksa, powiat jędrzejowski"
        suffix = f", powiat {powiat.group(1)}" if powiat else ""
        return [Place(f"{p}{suffix}", p) for p in parts[:3]]
    out: list[Place] = []
    pending: list[str] = []            # fragments before the first city (e.g. a street)
    for part, city in zip(parts, cities):
        if city:
            out.append(Place(", ".join([*pending, part]), city))
            pending = []
        elif out:
            last = out[-1]
            out[-1] = Place(f"{part}, {last.query}", last.city)
        else:
            pending.append(part)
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


def routes(session: requests.Session, home: Point, dests: list[Point]) -> dict[str, tuple[float, float]]:
    """{point key: (km, minutes)} – from the cache, missing ones from OSRM (table: from home to many places at once)."""
    out: dict[str, tuple[float, float]] = {}
    missing: list[Point] = []
    for d in dict.fromkeys(dests):
        cached = _cached_route(home, d)
        if cached:
            out[d.key] = cached
        else:
            missing.append(d)
    for i in range(0, len(missing), OSRM_BATCH):
        batch = missing[i:i + OSRM_BATCH]
        coords = ";".join(f"{p.lon},{p.lat}" for p in [home, *batch])
        r = session.get(OSRM_TABLE + coords, params={"sources": "0", "annotations": "distance,duration"}, timeout=30)
        r.raise_for_status()
        data = r.json()
        for p, dist, dur in zip(batch, data["distances"][0][1:], data["durations"][0][1:]):
            if dist is None or dur is None:
                continue
            km, minutes = round(dist / 1000, 1), round(dur / 60)
            _save_route(home, p, km, minutes)
            out[p.key] = (km, minutes)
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


def run(cfg: dict, user_id: int, log: Callable[[str], None], should_stop: Callable[[], bool],
        uids: list[str] | None = None, session: requests.Session | None = None,
        sleep: Callable[[float], None] = time.sleep) -> dict:
    """Computes `user_id`'s route (from the home in their `cfg`) for offers without a result. Returns statistics."""
    tc = cfg.get("travel") or {}
    session = session or new_session()
    geocoder = Geocoder(session, sleep)
    stats = {"checked": 0, "with_route": 0, "errors": 0}
    try:
        home = home_point(cfg, geocoder)
    except requests.RequestException as e:
        log(f"Commute: no connection to OpenStreetMap ({type(e).__name__}) – will try next time")
        return {**stats, "errors": 1}
    if home is None:
        log(f"Commute: starting place \"{(cfg.get('home') or {}).get('name')}\" not found – fix it in Settings")
        return {**stats, "errors": 1}
    offers = db.offers_for_travel(user_id, home.key, int(tc.get("max_per_run", 500)), uids)
    if not offers:
        log("Commute: everything computed")
        return stats
    log(f"Commute: computing for {len(offers)} offers…")
    extra = cfg.get("extra_cities") or {}
    try:
        located: dict[str, list[tuple[Place, Point]]] = {}
        for o in offers:
            if should_stop():
                break
            located[o["uid"]] = [(p, pt) for p in places(o["location"], extra) if (pt := geocoder.place(p))]
        found = routes(session, home, [pt for pts in located.values() for _, pt in pts])
    except requests.RequestException as e:
        log(f"Commute: interrupted – {type(e).__name__} (the rest next time)")
        stats["errors"] += 1
        found = {}
        located = {uid: pts for uid, pts in located.items() if all(pt.key in found for _, pt in pts)}
    for uid, pts in located.items():
        best = _nearest(pts, found)
        km, minutes, label = (best[0][0], best[0][1], best[1].query) if best else (None, None, "")
        db.save_travel(user_id, uid, home.key, km, minutes, label)
        stats["checked"] += 1
        stats["with_route"] += int(best is not None)
    log(f"Commute: computed {stats['checked']} offers ({stats['with_route']} with a route)")
    return stats
