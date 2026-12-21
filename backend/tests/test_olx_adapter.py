"""The OLX adapter: API pages, its errors, and the browser when the API is blocked."""
from __future__ import annotations

from conftest import USER

import pytest
import requests

from scraper.settings import settings_store
from scraper.sources.base import Context
from scraper.sources.olx import LIMIT, Olx, prerendered_state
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
