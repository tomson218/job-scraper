"""Driving distance and time from home: parsing offer locations, geocoding + routing (fake HTTP), filters, rules."""
from __future__ import annotations

from conftest import USER

import pytest

from scraper.settings import settings_store
from scraper.storage import db, db_checks, db_read
from scraper.parsing import models
from scraper.rules import rules
from scraper.jobs import travel
from scraper.jobs import travel_places
from scraper.jobs.travel_places import Place

HOME = (50.64, 20.30)
POINTS = {"jędrzejów": HOME, "kielce": (50.87, 20.63), "grzegórzki, kraków": (50.06, 19.95),
          "kraków": (50.06, 19.94), "warszawa": (52.23, 21.01)}
#: km and minutes from HOME for each destination (by its longitude)
ROUTES = {20.63: (38.6, 36), 19.95: (80.2, 62), 19.94: (80.1, 61), 21.01: (180.0, 140)}


class FakeResponse:
    def __init__(self, data):
        self.data = data

    def json(self):
        return self.data

    def raise_for_status(self):
        return None


class FakeSession:
    """Answers like Nominatim / OSRM and records the requests."""

    def __init__(self):
        self.geocoded: list[str] = []
        self.routed: list[str] = []

    def get(self, url, params=None, timeout=None):
        if url == travel.NOMINATIM:
            self.geocoded.append(params["q"])
            point = POINTS.get(params["q"].lower())
            return FakeResponse([{"lat": str(point[0]), "lon": str(point[1])}] if point else [])
        self.routed.append(url)
        coords = url.removeprefix(travel.OSRM_TABLE).split(";")[1:]
        lons = [float(c.split(",")[0]) for c in coords]
        return FakeResponse({"distances": [[0, *(ROUTES[lon][0] * 1000 for lon in lons)]],
                             "durations": [[0, *(ROUTES[lon][1] * 60 for lon in lons)]]})


def no_sleep(_seconds):
    return None


def run_travel(session, uids=None):
    return travel.run(settings_store.load(USER), USER, lambda _msg: None, lambda: False, uids, session=session, sleep=no_sleep)


def offer(url, location, **kw):
    return models.Offer("pracuj", kw.pop("title", "Analyst"), f"https://p/{url}", location=location, **kw)


# ------------------------------------------------------------------ parsing
@pytest.mark.parametrize("location,expected", [
    ("Kielce", [Place("Kielce", "Kielce")]),
    ("Kraków, Grzegórzki", [Place("Grzegórzki, Kraków", "Kraków")]),
    ("Zdalnie, Warszawa, Kraków", [Place("Warszawa", "Warszawa"), Place("Kraków", "Kraków")]),
    ("ul. Grunwaldzka 5, Kielce", [Place("ul. Grunwaldzka 5, Kielce", "Kielce")]),
    ("Kraków, Małopolskie, Poland", [Place("Kraków", "Kraków")]),
    ("Kuźnica Czeszycka (pow. milicki)", [Place("Kuźnica Czeszycka, powiat milicki", "Kuźnica Czeszycka")]),
    ("Zdalnie", []),
])
def test_places_are_read_from_offer_location(location, expected):
    result = travel_places.places(location)

    assert result == expected


# ------------------------------------------------------------------ computing
def test_nearest_city_of_a_multi_city_offer_is_used(seed):
    uid, = seed(offer(1, "Warszawa, Kraków, Grzegórzki"))

    run_travel(FakeSession())

    result = {k: db.get_offer(USER, uid)[k] for k in ("travel_km", "travel_min", "travel_place")}
    expected = {"travel_km": 80.2, "travel_min": 62, "travel_place": "Grzegórzki, Kraków"}
    assert result == expected


def test_remote_only_offer_is_marked_as_checked_without_a_route(seed):
    uid, = seed(offer(1, "Zdalnie", remote=True))

    run_travel(FakeSession())

    result = (db.get_offer(USER, uid)["travel_km"], bool(db.get_offer(USER, uid)["travel_checked"]))
    expected = (None, True)
    assert result == expected


def test_places_and_routes_are_cached_between_runs(seed):
    seed(offer(1, "Kielce"))
    first = FakeSession()
    run_travel(first)
    seed(offer(2, "Kielce"))
    second = FakeSession()

    run_travel(second)

    result = (second.geocoded, second.routed)
    expected = ([], [])
    assert result == expected


def test_unknown_district_falls_back_to_the_city(seed):
    uid, = seed(offer(1, "Kielce, Nieznana Dzielnica"))

    run_travel(FakeSession())

    result = db.get_offer(USER, uid)["travel_km"]
    expected = 38.6
    assert result == expected


def test_changing_home_recomputes_distances(seed):
    uid, = seed(offer(1, "Kielce"))
    run_travel(FakeSession())
    cfg = settings_store.load(USER)
    cfg["home"] = {"name": "Inny dom", "lat": 50.87, "lon": 20.63}
    settings_store.save(USER, cfg)

    result = [o["uid"] for o in db_checks.offers_for_travel(USER, "50.8700,20.6300", 100)]
    expected = [uid]
    assert result == expected


def test_unknown_home_stops_the_job(seed):
    seed(offer(1, "Kielce"))
    cfg = settings_store.load(USER)
    cfg["home"] = {"name": "Nie ma takiego miejsca"}
    settings_store.save(USER, cfg)

    result = run_travel(FakeSession())["errors"]
    expected = 1
    assert result == expected


# ------------------------------------------------------------------ filters, sorting, rules, API
@pytest.fixture
def distances(seed):
    near, far, unknown = seed(offer(1, "Kielce"), offer(2, "Warszawa"), offer(3, "Zdalnie", remote=True))
    run_travel(FakeSession())
    return near, far, unknown


def test_max_km_filter_keeps_only_close_offers(distances):
    near, _far, _unknown = distances

    result = [o["uid"] for o in db_read.query_offers(USER, max_km=50)[0]]
    expected = [near]
    assert result == expected


def test_distance_sort_puts_offers_without_a_route_last(distances):
    result = [o["uid"] for o in db_read.query_offers(USER, sort="distance")[0]]
    expected = list(distances)
    assert result == expected


def test_rule_with_max_km_matches_only_offers_within_range(distances):
    near, far, _unknown = distances
    cfg = settings_store.load(USER)
    cfg["rules"] = [{"id": "near", "name": "Blisko", "when": {"max_km": 50}, "action": {"status": "interesting"}}]
    cfg["blacklist"] = {}

    rules.apply(cfg, USER)

    result = (db.get_offer(USER, near)["status"], db.get_offer(USER, far)["status"])
    expected = ("interesting", "new")
    assert result == expected


def test_api_offers_filter_and_sort_by_distance(client, distances):
    near, far, _unknown = distances

    result = [o["uid"] for o in client.get("/api/offers?max_km=500&sort=distance").get_json()["offers"]]
    expected = [near, far]
    assert result == expected


def test_settings_home_keeps_coordinates_only_for_the_same_name(client):
    client.put("/api/config", json={"home": {"name": "Jędrzejów", "lat": 50.64, "lon": 20.30}})

    result = client.put("/api/config", json={"home": {"name": "Kielce"}}).get_json()["home"]
    expected = {"name": "Kielce"}
    assert result == expected


def test_meta_exposes_home_name(client):
    result = client.get("/api/meta").get_json()["home"]
    expected = "Jędrzejów"
    assert result == expected
