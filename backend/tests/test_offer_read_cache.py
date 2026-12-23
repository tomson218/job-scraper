"""Redis cache of the offer reads (scraper/storage/offer_cache.py, api/caching.py), on fakeredis – no server needed."""
from __future__ import annotations

import fakeredis
import pytest

from conftest import USER
from scraper.jobs import runner
from scraper.parsing.models import Offer
from scraper.storage import offer_cache


class BrokenRedis:
    """A Redis client whose every call fails (server down)."""

    def __getattr__(self, _name):
        def fail(*_args, **_kwargs):
            raise ConnectionError("redis is down")
        return fail


@pytest.fixture
def redis_on(monkeypatch):
    store = offer_cache.ReadCache(fakeredis.FakeRedis())
    monkeypatch.setattr(offer_cache, "_instance", store)
    return store


def _cache_header(response) -> str | None:
    return response.headers.get("X-Cache")


def test_repeated_list_comes_from_redis(client, sample_offers, redis_on):
    first = client.get("/api/offers?status=all")
    second = client.get("/api/offers?status=all")

    result = (_cache_header(first), _cache_header(second), second.get_json() == first.get_json())
    expected = ("MISS", "HIT", True)
    assert result == expected


def test_order_of_query_parameters_does_not_matter(client, sample_offers, redis_on):
    client.get("/api/offers?status=all&limit=5")

    result = _cache_header(client.get("/api/offers?limit=5&status=all"))
    expected = "HIT"
    assert result == expected


def test_uids_and_meta_are_cached_too(client, sample_offers, redis_on):
    client.get("/api/offers/uids?status=all")
    client.get("/api/meta")

    result = (_cache_header(client.get("/api/offers/uids?status=all")), _cache_header(client.get("/api/meta")))
    expected = ("HIT", "HIT")
    assert result == expected


def test_own_change_shows_at_once(client, sample_offers, redis_on):
    client.get("/api/offers?status=all")

    client.patch(f"/api/offers/{sample_offers[0]}", json={"note": "call on Monday"})
    after = client.get("/api/offers?status=all")

    notes = {o["uid"]: o["note"] for o in after.get_json()["offers"]}
    result = (_cache_header(after), notes[sample_offers[0]])
    expected = ("MISS", "call on Monday")
    assert result == expected


def test_one_users_change_keeps_the_other_users_cache(client, plain_client, sample_offers, redis_on):
    client.get("/api/offers?status=all")

    plain_client.patch(f"/api/offers/{sample_offers[0]}", json={"starred": 1})

    result = _cache_header(client.get("/api/offers?status=all"))
    expected = "HIT"
    assert result == expected


def test_users_never_get_each_others_answers(client, plain_client, sample_offers, redis_on):
    client.patch(f"/api/offers/{sample_offers[0]}", json={"note": "admin's own note"})
    client.get("/api/offers?status=all")

    response = plain_client.get("/api/offers?status=all")

    notes = {o["uid"]: o["note"] for o in response.get_json()["offers"]}
    result = (_cache_header(response), notes[sample_offers[0]])
    expected = ("MISS", "")
    assert result == expected


def test_admin_edit_refreshes_every_users_list(client, plain_client, sample_offers, redis_on):
    plain_client.get("/api/offers?status=all")

    client.patch(f"/api/admin/offers/{sample_offers[0]}", json={"title": "Corrected title"})
    after = plain_client.get("/api/offers?status=all")

    titles = {o["uid"]: o["title"] for o in after.get_json()["offers"]}
    result = (_cache_header(after), titles[sample_offers[0]])
    expected = ("MISS", "Corrected title")
    assert result == expected


def test_newly_fetched_offers_appear_at_once(client, seed, sample_offers, redis_on):
    client.get("/api/offers?status=all")

    seed(Offer("pracuj", "Brand new offer", "https://p/new", company="Delta"))
    after = client.get("/api/offers?status=all")

    result = (_cache_header(after), after.get_json()["total"])
    expected = ("MISS", 4)
    assert result == expected


def test_a_finished_background_job_refreshes_the_lists(client, sample_offers, redis_on):
    client.get("/api/offers?status=all")

    runner._then_refresh_reads(lambda _arg: None, None)

    result = _cache_header(client.get("/api/offers?status=all"))
    expected = "MISS"
    assert result == expected


def test_without_redis_the_panel_reads_the_database(client, sample_offers):
    response = client.get("/api/offers?status=all")

    result = (response.status_code, _cache_header(response), response.get_json()["total"])
    expected = (200, None, 3)
    assert result == expected


def test_redis_down_falls_back_to_the_database(client, sample_offers, monkeypatch):
    monkeypatch.setattr(offer_cache, "_instance", offer_cache.ReadCache(BrokenRedis()))

    response = client.get("/api/offers?status=all")

    result = (response.status_code, _cache_header(response), response.get_json()["total"])
    expected = (200, None, 3)
    assert result == expected


def test_saved_answers_expire_after_the_ttl(client, sample_offers, monkeypatch):
    store = offer_cache.ReadCache(fakeredis.FakeRedis(), ttl_seconds=120)
    monkeypatch.setattr(offer_cache, "_instance", store)

    client.get("/api/offers?status=all")

    key = store.key_for(USER, "/api/offers?status=all")
    result = 0 < store.client.ttl(key) <= 120
    expected = True
    assert result == expected
