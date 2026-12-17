"""Job board adapters that talk to an API or the browser: OLX, nofluffjobs, Remotive, solid.jobs/inhire.io.

Fake HTTP and a fake browser – no internet, no Chromium."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
import requests

from conftest import USER

from scraper.settings import settings_store
from scraper.sources.base import Context
from scraper.sources.listing import SolidJobs
from scraper.sources.nofluffjobs import PAGE_SIZE, NoFluffJobs
from scraper.sources.olx import LIMIT, Olx, prerendered_state
from scraper.sources.remotive import Remotive
from scraper.storage import db
from scraper.web.net import Blocked


class FakeResponse:
    def __init__(self, data, content: bytes = b"{}"):
        self.data = data
        self.content = content

    def json(self):
        return self.data


def http_error(code: int) -> requests.HTTPError:
    resp = requests.Response()
    resp.status_code = code
    return requests.HTTPError(f"HTTP {code}", response=resp)


class FakeHttp:
    """Each call is answered by the next item of `answers`: a dict/list (JSON) or an exception to raise."""

    def __init__(self, answers: list):
        self.answers = list(answers)
        self.calls: list[dict] = []

    def _answer(self, **call):
        self.calls.append(call)
        a = self.answers.pop(0)
        if isinstance(a, Exception):
            raise a
        return FakeResponse(a)

    def get(self, url, *, params=None, headers=None, timeout=25):
        return self._answer(url=url, params=params)

    def post_json(self, url, body, *, params=None, headers=None, timeout=25):
        return self._answer(url=url, body=body, params=params)


class FakeBrowser:
    """Returns the prepared render result for every URL and records the URLs."""

    def __init__(self, result: dict | None = None, blocked_urls: tuple = ()):
        self.result = {"html": "", "links": [], "json": [], "blocked": False, **(result or {})}
        self.blocked_urls = blocked_urls
        self.urls: list[str] = []

    def render(self, url, **_kwargs):
        self.urls.append(url)
        return {**self.result, "blocked": url in self.blocked_urls or self.result["blocked"]}

    def close(self):
        pass


def make_ctx(answers=(), browser: FakeBrowser | None = None, *, keywords=("Python",), max_pages=3,
             sources: dict | None = None, stop=lambda: False) -> tuple[Context, list[str]]:
    cfg = {**settings_store.load(USER), "keywords": list(keywords), "max_pages": max_pages}
    if sources:
        cfg["sources"] = {**cfg["sources"], **sources}
    logs: list[str] = []
    ctx = Context(cfg, logs.append, stop)
    ctx.http = FakeHttp(list(answers))
    ctx._browser = browser
    return ctx, logs


def olx_row(n: int, title: str = "Python Developer") -> dict:
    return {"title": f"{title} {n}", "url": f"https://www.olx.pl/oferta/praca/oferta-CID4-ID{n}.html"}


# ---------------------------------------------------------------- OLX

def test_olx_api_pages_until_there_is_no_next_link():
    page1 = {"data": [olx_row(i) for i in range(LIMIT)], "links": {"next": {"href": "x"}}}
    page2 = {"data": [olx_row(100)], "links": {}}
    ctx, _ = make_ctx([page1, page2])

    offers = Olx(ctx).search("Python")

    result = (len(offers), [c["params"]["offset"] for c in ctx.http.calls])
    expected = (LIMIT + 1, [0, LIMIT])
    assert result == expected


def test_olx_retries_the_first_page_without_sort_parameters_after_http_400():
    ctx, logs = make_ctx([http_error(400), {"data": [olx_row(1)]}])

    offers = Olx(ctx).search("Python")

    result = (len(offers), "sort_by" in ctx.http.calls[1]["params"], any("simpler" in m for m in logs))
    expected = (1, False, True)
    assert result == expected


def test_olx_http_400_on_a_later_page_ends_the_results():
    page1 = {"data": [olx_row(i) for i in range(LIMIT)], "links": {"next": {"href": "x"}}}
    ctx, _ = make_ctx([page1, http_error(400)])

    result = len(Olx(ctx).search("Python"))
    expected = LIMIT
    assert result == expected


def test_olx_other_http_errors_are_raised():
    ctx, _ = make_ctx([http_error(500)])

    with pytest.raises(requests.HTTPError):
        Olx(ctx).search("Python")


def test_olx_api_error_payload_is_an_error():
    ctx, _ = make_ctx([{"error": {"title": "Invalid request"}}])

    with pytest.raises(ValueError, match="OLX API"):
        Olx(ctx).search("Python")


def test_olx_blocked_api_switches_to_the_browser_for_this_and_further_phrases():
    state = '{"listing": {"ads": [%s]}}' % ",".join(
        f'{{"title": "{r["title"]}", "url": "{r["url"]}"}}' for r in (olx_row(1), olx_row(2)))
    html = "<script>window.__PRERENDERED_STATE__ = " + _js_string(state) + ";</script>"
    captured = [{"url": "x", "data": {"items": [olx_row(3)]}}]
    browser = FakeBrowser({"html": html, "json": captured})
    ctx, _ = make_ctx([Blocked("HTTP 403")], browser)
    olx = Olx(ctx)

    first = olx.search("Python Developer")
    olx.search("Excel")

    result = (len(first), browser.urls, len(ctx.http.calls))
    expected = (3, ["https://www.olx.pl/praca/q-python-developer/", "https://www.olx.pl/praca/q-excel/"], 1)
    assert result == expected


def test_olx_browser_falls_back_to_links_when_the_page_has_no_data():
    links = [{"href": olx_row(7)["url"], "heading": "Kierowca kat. B", "text": "", "card": "Kielce"},
             {"href": "https://www.olx.pl/motoryzacja/", "heading": "Motoryzacja", "text": ""}]
    ctx, _ = make_ctx([Blocked("HTTP 429")], FakeBrowser({"links": links}))

    result = [o.title for o in Olx(ctx).search("Kierowca")]
    expected = ["Kierowca kat. B"]
    assert result == expected


def test_olx_verification_screen_in_the_browser_is_blocked():
    ctx, _ = make_ctx([Blocked("HTTP 403")], FakeBrowser({"blocked": True}))

    with pytest.raises(Blocked, match="verification"):
        Olx(ctx).search("Python")


@pytest.mark.parametrize("html", ["", "<p>no state</p>", 'window.__PRERENDERED_STATE__ = "{not json";'])
def test_olx_prerendered_state_is_none_when_missing_or_broken(html):
    result = prerendered_state(html)
    expected = None
    assert result == expected


def _js_string(text: str) -> str:
    """JSON as a JS string literal – how OLX embeds it."""
    import json
    return json.dumps(text)


# ---------------------------------------------------------------- nofluffjobs

def nfj_row(n: int, title: str = "Python Developer") -> dict:
    return {"url": f"python-dev-{n}", "title": f"{title} {n}", "name": "Firma"}


def test_nofluff_uses_the_first_query_format_that_filters_and_pages_with_it():
    unfiltered = [nfj_row(i, "Java Developer") for i in range(5)]
    full = [nfj_row(i) for i in range(PAGE_SIZE)]
    ctx, _ = make_ctx([{"postings": unfiltered}, {"postings": full}, {"postings": [nfj_row(999)]}])
    nfj = NoFluffJobs(ctx)

    offers = nfj.search("Python")

    result = (len(offers), nfj._body_variant, [c["params"]["page"] for c in ctx.http.calls])
    expected = (PAGE_SIZE + 1, "keyword", [1, 1, 2])
    assert result == expected


def test_nofluff_remembers_the_query_format_for_the_next_phrase():
    ctx, _ = make_ctx([{"postings": [nfj_row(1)]}, {"postings": [nfj_row(2, "SQL")]}], max_pages=1)
    nfj = NoFluffJobs(ctx)
    nfj.search("Python")

    nfj.search("SQL")

    result = list(ctx.http.calls[1]["body"])
    expected = ["rawSearch", "page", "pageSize"]
    assert result == expected


def test_nofluff_skips_a_query_format_that_fails():
    ctx, _ = make_ctx([ValueError("bad body"), {"postings": [nfj_row(1)]}], max_pages=1)
    nfj = NoFluffJobs(ctx)

    offers = nfj.search("Python")

    result = (len(offers), nfj._body_variant)
    expected = (1, "keyword")
    assert result == expected


def test_nofluff_uses_the_browser_when_no_query_format_filters():
    java = {"postings": [nfj_row(1, "Java Developer")]}
    captured = [{"url": "x", "data": {"list": [nfj_row(5)]}}]
    browser = FakeBrowser({"json": captured})
    ctx, logs = make_ctx([java, java, java], browser)

    offers = NoFluffJobs(ctx).search("Python")

    result = ([o.url for o in offers], any("does not filter" in m for m in logs))
    expected = (["https://nofluffjobs.com/pl/job/python-dev-5"], True)
    assert result == expected


def test_nofluff_blocked_api_falls_back_to_links_in_the_browser():
    links = [{"href": "https://nofluffjobs.com/pl/job/python-dev-x", "heading": "Python Developer", "text": ""}]
    ctx, _ = make_ctx([Blocked("HTTP 403")], FakeBrowser({"links": links}))

    result = [o.title for o in NoFluffJobs(ctx).search("Python")]
    expected = ["Python Developer"]
    assert result == expected


def test_nofluff_zero_results_count_as_filtered():
    result = NoFluffJobs._filtered_ratio([], "Python")
    expected = 1.0
    assert result == expected


# ---------------------------------------------------------------- Remotive

def remotive_job(**over) -> dict:
    return {"title": "Senior Python Engineer", "url": "https://remotive.com/job/1", "company_name": "Acme",
            "candidate_required_location": "Europe", "publication_date": "2026-12-01T10:00:00",
            "tags": ["python", "django"], "category": "Software Development", **over}


def test_remotive_keeps_matching_offers_from_allowed_locations():
    jobs = [remotive_job(),
            remotive_job(url="https://remotive.com/job/2", candidate_required_location="USA only"),
            remotive_job(url="https://remotive.com/job/3", title="Sales Manager", tags=[]),
            remotive_job(url="https://remotive.com/job/4", candidate_required_location=None),
            remotive_job(url="", title="Python without a link")]
    ctx, _ = make_ctx([{"jobs": jobs}])

    offers = Remotive(ctx).fetch()

    result = [(o.url, o.location) for o in offers]
    expected = [("https://remotive.com/job/1", "Zdalnie (Europe)"), ("https://remotive.com/job/4", "Zdalnie (Worldwide)")]
    assert result == expected


def test_remotive_treats_a_large_monthly_amount_as_yearly():
    ctx, _ = make_ctx([{"jobs": [remotive_job(salary="$90000 - $120000")]}])

    o = Remotive(ctx).fetch()[0]

    result = (o.salary_min, o.salary_period)
    expected = (90000, "year")
    assert result == expected


def test_remotive_skips_the_fetch_within_the_api_time_limit():
    db.set_meta("remotive_last_fetch", (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat())
    ctx, logs = make_ctx([])

    offers = Remotive(ctx).fetch()

    result = (offers, len(ctx.http.calls), any("skipping" in m for m in logs))
    expected = ([], 0, True)
    assert result == expected


def test_remotive_records_the_fetch_time_and_fetches_again_after_the_limit():
    db.set_meta("remotive_last_fetch", (datetime.now(timezone.utc) - timedelta(hours=7)).isoformat())
    ctx, _ = make_ctx([{"jobs": []}])

    Remotive(ctx).fetch()

    last = datetime.fromisoformat(db.get_meta("remotive_last_fetch"))
    result = datetime.now(timezone.utc) - last < timedelta(minutes=1)
    expected = True
    assert result == expected


# ---------------------------------------------------------------- solid.jobs / inhire.io (list in the browser)

LISTING = {"solidjobs": {"enabled": True, "list_urls": ["https://solid.jobs/offers/{kw}", "https://solid.jobs/all"],
                         "link_pattern": "/offer/"}}


def listing_links() -> list[dict]:
    return [{"href": "https://solid.jobs/offer/1", "heading": "Python Developer", "text": ""},
            {"href": "https://solid.jobs/offer/2", "heading": "Java Developer", "text": ""},
            {"href": "https://solid.jobs/about", "heading": "About us", "text": ""}]


def test_listing_opens_every_url_per_phrase_and_keeps_only_matching_offers():
    browser = FakeBrowser({"links": listing_links()})
    ctx, _ = make_ctx(browser=browser, keywords=["Python|Py", "C# Developer"], sources=LISTING)

    offers = SolidJobs(ctx).fetch()

    result = (browser.urls, [(o.url, o.keywords) for o in offers])
    expected = (["https://solid.jobs/offers/Python", "https://solid.jobs/offers/C%23%20Developer", "https://solid.jobs/all"],
                [("https://solid.jobs/offer/1", ["Python"])])
    assert result == expected


def test_listing_skips_a_page_with_a_verification_screen():
    browser = FakeBrowser({"links": listing_links()}, blocked_urls=("https://solid.jobs/all",))
    ctx, logs = make_ctx(browser=browser, sources=LISTING)

    offers = SolidJobs(ctx).fetch()

    result = (len(offers), any("verification screen" in m for m in logs))
    expected = (1, True)
    assert result == expected


def test_listing_stops_opening_pages_when_asked_to_stop():
    browser = FakeBrowser({"links": listing_links()})
    ctx, _ = make_ctx(browser=browser, sources=LISTING, stop=lambda: True)

    offers = SolidJobs(ctx).fetch()

    result = (browser.urls, offers)
    expected = ([], [])
    assert result == expected


def test_listing_without_urls_fetches_nothing():
    browser = FakeBrowser()
    ctx, _ = make_ctx(browser=browser, sources={"solidjobs": {"enabled": True, "list_urls": []}})

    result = (SolidJobs(ctx).fetch(), browser.urls)
    expected = ([], [])
    assert result == expected
