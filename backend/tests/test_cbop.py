"""CBOP (oferty.praca.gov.pl) adapter: parsing the API response and paging – fake HTTP, no internet."""
from __future__ import annotations

from conftest import USER

import pytest

from scraper.settings import config, settings_store
from scraper.sources import BY_KEY
from scraper.sources.base import Context
from scraper.sources.cbop import API, Cbop, parse

#: one offer in the shape returned by POST /portal-api/v3/oferta/wyszukiwanie (fields trimmed)
ITEM = {
    "id": "46c52c4b53b448daed1fa4c80f81f029",
    "stanowisko": "Magazynier\n(k/m)",
    "pracodawca": "Firma Logistyczna Sp. z o.o.",
    "miejscePracy": "Jędrzejów, świętokrzyskie",
    "rodzajUmowy": "Umowa o pracę na czas określony",
    "typOferty": "oferta pracy",
    "wynagrodzenie": "od 33,50 do 42,00 PLN /godz.",
    "dataDodaniaCbop": "26.11.2026",
}


def page(items: list[dict], last: bool) -> dict:
    return {"status": 200, "msg": "OK", "payload": {"ofertyPracyPage": {"content": items, "last": last}}}


class FakeResponse:
    def __init__(self, data: dict):
        self.data = data

    def json(self):
        return self.data


class FakeHttp:
    """Answers the CBOP search with prepared pages and records the requests."""

    def __init__(self, pages: list[dict]):
        self.pages = pages
        self.requests: list[tuple] = []

    def post_json(self, url, body, *, params=None, timeout=25):
        self.requests.append((url, body, params))
        return FakeResponse(self.pages[params["page"]])


def adapter(pages: list[dict], max_pages: int = 3) -> tuple[Cbop, FakeHttp]:
    cfg = {**settings_store.load(USER), "max_pages": max_pages}
    ctx = Context(cfg, lambda _m: None, lambda: False)
    ctx.http = FakeHttp(pages)
    return Cbop(ctx), ctx.http


def test_parse_builds_a_complete_offer():
    o = parse(ITEM)

    result = {"title": o.title, "url": o.url, "company": o.company, "location": o.location,
              "contracts": o.contracts, "salary": (o.salary_min, o.salary_max, o.salary_period),
              "published": o.published_at, "voivodeships": o.to_row()["voivodeship"]}
    expected = {"title": "Magazynier (k/m)",
                "url": "https://oferty.praca.gov.pl/portal/lista-ofert/szczegoly-oferty/46c52c4b53b448daed1fa4c80f81f029",
                "company": "Firma Logistyczna Sp. z o.o.", "location": "Jędrzejów, świętokrzyskie",
                "contracts": ["uop"], "salary": (33.5, 42.0, "hour"), "published": "2026-11-26T00:00:00+00:00",
                "voivodeships": ",swietokrzyskie,"}
    assert result == expected


@pytest.mark.parametrize("text,expected", [
    ("od 33,00 do 40,00 PLN", "hour"),       # CBOP often omits the period
    ("od 5 900 PLN", "month"),
    ("od 33,50 do 42,00 PLN /godz.", "hour"),
])
def test_salary_period_without_a_stated_period(text, expected):
    result = parse({**ITEM, "wynagrodzenie": text}).salary_period
    assert result == expected


def test_parse_skips_offers_without_id_or_title():
    result = (parse({**ITEM, "id": ""}), parse({**ITEM, "stanowisko": "  "}))
    expected = (None, None)
    assert result == expected


def test_search_sends_the_phrase_as_job_title_and_stops_on_the_last_page():
    cbop, http = adapter([page([ITEM], last=False), page([{**ITEM, "id": "b"}], last=True), page([], last=True)])

    offers = cbop.search("magazynier")

    result = {"offers": len(offers), "requests": http.requests}
    expected = {"offers": 2, "requests": [
        (API, {"stanowiska": ["magazynier"]}, {"page": 0, "size": 50}),
        (API, {"stanowiska": ["magazynier"]}, {"page": 1, "size": 50}),
    ]}
    assert result == expected


def test_search_respects_pages_per_phrase():
    cbop, http = adapter([page([ITEM], last=False)] * 5, max_pages=1)

    cbop.search("kierowca")

    result = len(http.requests)
    expected = 1
    assert result == expected


def test_cbop_is_registered_and_enabled_by_default():
    result = ("cbop" in BY_KEY, settings_store.load(USER)["sources"]["cbop"]["enabled"])
    expected = (True, True)
    assert result == expected
