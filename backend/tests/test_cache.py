"""Redis cache of search results and expired offers (scraper/storage/cache.py), on fakeredis – no server needed."""
from __future__ import annotations

import fakeredis
import pytest

from scraper.storage import cache
from scraper.storage.cache import OfferCache
from scraper.parsing.models import Offer


class _BrokenRedis:
    """Every call fails, like a Redis server that went down."""

    def __getattr__(self, _name):
        def fail(*_args, **_kwargs):
            raise ConnectionError("redis is down")
        return fail


@pytest.fixture
def redis_cache():
    return OfferCache(fakeredis.FakeRedis())


def _offer(url: str = "https://www.praca.pl/analityk_11700001.html") -> Offer:
    return Offer(source="pracapl", title="Analityk danych", url=url, company="Alfa", salary_min=7000.0,
                 tags=["SQL"], contracts=["uop"], employment=["full"])


def test_a_phrase_asks_the_board_once_and_then_reads_the_cache(redis_cache):
    calls = []

    def ask_board():
        calls.append(1)
        return [_offer()]

    redis_cache.search("pracapl", "Analityk danych", 2, ask_board)
    offers, is_cached = redis_cache.search("pracapl", "analityk  DANYCH", 2, ask_board)

    result = (len(calls), is_cached, offers)
    expected = (1, True, [_offer()])
    assert result == expected


@pytest.mark.parametrize("source, term, pages", [
    ("infopraca", "Analityk danych", 2),
    ("pracapl", "Kierowca", 2),
    ("pracapl", "Analityk danych", 3),
])
def test_another_board_phrase_or_page_count_is_not_a_cache_hit(redis_cache, source, term, pages):
    redis_cache.search("pracapl", "Analityk danych", 2, lambda: [_offer()])

    result = redis_cache.cached_search(source, term, pages)

    expected = None
    assert result == expected


def test_search_results_expire_after_their_time(redis_cache):
    redis_cache.search("pracapl", "Analityk danych", 2, lambda: [_offer()])

    result = redis_cache.client.ttl(cache.search_key("pracapl", "Analityk danych", 2))

    expected = 120 * 60
    assert result == expected


def test_a_board_error_is_not_cached(redis_cache):
    def broken_board():
        raise TimeoutError("board too slow")

    with pytest.raises(TimeoutError):
        redis_cache.search("pracapl", "Analityk danych", 2, broken_board)
    result = redis_cache.cached_search("pracapl", "Analityk danych", 2)

    expected = None
    assert result == expected


def test_expired_urls_are_found_also_with_tracking_parameters(redis_cache):
    redis_cache.mark_expired(["https://www.aplikuj.pl/oferta/1/a", "https://www.aplikuj.pl/oferta/2/b"])

    result = redis_cache.expired_urls(["https://www.aplikuj.pl/oferta/1/a?utm_source=x",
                                       "https://www.aplikuj.pl/oferta/2/b", "https://www.aplikuj.pl/oferta/3/c"])

    expected = {"https://www.aplikuj.pl/oferta/1/a?utm_source=x", "https://www.aplikuj.pl/oferta/2/b"}
    assert result == expected


def test_an_offer_back_online_is_no_longer_expired(redis_cache):
    redis_cache.mark_expired(["https://www.aplikuj.pl/oferta/1/a"])

    redis_cache.forget_expired("https://www.aplikuj.pl/oferta/1/a")
    result = redis_cache.expired_urls(["https://www.aplikuj.pl/oferta/1/a"])

    expected = set()
    assert result == expected


def test_expired_offers_are_copied_from_the_database_only_once(redis_cache):
    loads = []

    def dead_urls():
        loads.append(1)
        return ["https://www.aplikuj.pl/oferta/1/a"]

    first = redis_cache.warm_expired(dead_urls)
    second = redis_cache.warm_expired(dead_urls)

    result = (first, second, len(loads), redis_cache.expired_urls(["https://www.aplikuj.pl/oferta/1/a"]))
    expected = (1, 0, 1, {"https://www.aplikuj.pl/oferta/1/a"})
    assert result == expected


@pytest.mark.parametrize("client", [None, _BrokenRedis()], ids=["off", "redis-down"])
def test_without_a_working_redis_every_call_falls_back_to_the_board(client):
    off = OfferCache(client)
    off.mark_expired(["https://www.aplikuj.pl/oferta/1/a"])

    result = (off.search("pracapl", "Kierowca", 2, lambda: [_offer()]),
              off.expired_urls(["https://www.aplikuj.pl/oferta/1/a"]), off.warm_expired(lambda: ["x"]))

    expected = (([_offer()], False), set(), 0)
    assert result == expected


def test_without_redis_url_the_cache_is_off(monkeypatch):
    monkeypatch.delenv("REDIS_URL", raising=False)
    monkeypatch.setattr(cache, "_instance", None)

    result = cache.get().is_on

    expected = False
    assert result == expected


# ----------------------------------------------------------------- the cache in a whole fetch

GONE_URL = "https://board.test/gone"


class _CountingBoard:
    """A job board that remembers how many times it was asked and lists one live and one expired offer."""
    calls: list[str] = []

    @classmethod
    def make(cls):
        from scraper.sources.base import Source

        class Board(Source):
            key = "testboard"
            name = "Test board"

            def search(self, term):
                cls.calls.append(term)
                return [Offer(source="testboard", title=f"{term} live", url=f"https://board.test/live/{term}"),
                        Offer(source="testboard", title=f"{term} gone", url=GONE_URL)]
        return Board


@pytest.fixture
def fetch_with_redis(monkeypatch):
    from scraper.jobs import runner
    monkeypatch.setattr(cache, "_instance", OfferCache(fakeredis.FakeRedis()))
    _CountingBoard.calls = []
    monkeypatch.setattr(runner, "ALL", [_CountingBoard.make()])
    return lambda: runner.Runner().run(check_alive=False)["testboard"]


def test_a_second_fetch_reads_every_phrase_from_the_cache(fetch_with_redis):
    first = fetch_with_redis()
    asked_first = len(_CountingBoard.calls)
    second = fetch_with_redis()

    result = (asked_first > 0, len(_CountingBoard.calls) == asked_first, second["found"] == first["found"])
    expected = (True, True, True)
    assert result == expected


def test_offers_known_to_be_expired_are_skipped_when_fetching(fetch_with_redis):
    from scraper.storage import db
    cache.get().mark_expired([GONE_URL])

    fetch_with_redis()
    with db.connect() as con:
        titles = [r["title"] for r in con.execute("SELECT title FROM offers WHERE source='testboard'")]

    result = (len(titles) > 0, any(t.endswith(" gone") for t in titles))
    expected = (True, False)
    assert result == expected
