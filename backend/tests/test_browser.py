"""Browser wrapper (scraper/web/browser.py) on a fake Playwright – Chromium is never started."""
from __future__ import annotations

import json
import sys
import types

import pytest

from scraper.web import browser as browser_mod
from scraper.web.browser import Browser


class FakeButton:
    def __init__(self, page, label: str, present: bool, broken: bool = False):
        self.page, self.label, self.present, self.broken = page, label, present, broken

    def count(self):
        if self.broken:
            raise RuntimeError("detached")
        return 1 if self.present else 0

    @property
    def first(self):
        return self

    def is_visible(self):
        return True

    def click(self, timeout=0):
        self.page.clicked.append(self.label)


class FakeResponse:
    def __init__(self, url, body: bytes, content_type="application/json", ok=True):
        self.url, self._body, self.headers, self.ok = url, body, {"content-type": content_type}, ok

    def body(self):
        return self._body


class FakePage:
    def __init__(self, html: str, buttons: set[str], responses: list, broken_buttons: set[str] = frozenset()):
        self.html, self.buttons, self.responses, self.broken = html, buttons, responses, broken_buttons
        self.clicked: list[str] = []
        self.visited: list[str] = []
        self.closed = False
        self.mouse = types.SimpleNamespace(wheel=lambda *_: None)
        self._handlers = []

    def on(self, event, handler):
        self._handlers.append(handler)

    def goto(self, url, **_kwargs):
        self.visited.append(url)
        for r in self.responses:
            for h in self._handlers:
                h(r)

    def wait_for_timeout(self, _ms):
        pass

    def get_by_role(self, _role, name, exact=False):
        return FakeButton(self, name, name in self.buttons, broken=name in self.broken)

    def add_style_tag(self, content):
        pass

    def content(self):
        return self.html

    def evaluate(self, _js):
        return [{"href": "https://example.com/offer/1", "text": "Offer", "heading": "Offer", "card": "Offer"}]

    def close(self):
        self.closed = True


class FakePlaywright:
    """Stands in for `sync_playwright().start()` and records what was opened and closed."""

    def __init__(self, page: FakePage):
        self.page = page
        self.launch_args: dict = {}
        self.events: list[str] = []
        self.chromium = types.SimpleNamespace(launch=self._launch)

    def _launch(self, **kwargs):
        self.launch_args = kwargs
        pw = self

        class Ctx:
            def add_init_script(self, _s):
                pass

            def new_page(self):
                return pw.page

            def close(self):
                pw.events.append("context closed")

        class Br:
            def new_context(self, **_kw):
                return Ctx()

            def close(self):
                pw.events.append("browser closed")

        return Br()

    def start(self):
        return self

    def stop(self):
        self.events.append("playwright stopped")


@pytest.fixture
def fake_playwright(monkeypatch):
    """Installs a fake playwright.sync_api; returns a function that builds the page to serve."""
    monkeypatch.setattr(browser_mod.time, "sleep", lambda _s: None)
    holder = {}

    def install(html="<html></html>", buttons=(), responses=(), broken_buttons=()):
        page = FakePage(html, set(buttons), list(responses), set(broken_buttons))
        pw = FakePlaywright(page)
        holder["pw"] = pw
        module = types.ModuleType("playwright.sync_api")
        module.sync_playwright = lambda: pw
        monkeypatch.setitem(sys.modules, "playwright.sync_api", module)
        return pw

    return install


def test_render_returns_html_links_and_captured_json(fake_playwright):
    data = {"offers": [1, 2]}
    pw = fake_playwright(html="<html>list</html>", responses=[
        FakeResponse("https://api/offers", json.dumps(data).encode()),
        FakeResponse("https://api/page", b"<html>", content_type="text/html"),
        FakeResponse("https://api/error", b"{}", ok=False),
        FakeResponse("https://api/broken", b"{not json"),
    ])

    with Browser(headless=True) as b:
        res = b.render("https://example.com/list", scrolls=1)

    result = {"html": res["html"], "json": res["json"], "links": len(res["links"]), "blocked": res["blocked"],
              "page_closed": pw.page.closed, "headless": pw.launch_args["headless"]}
    expected = {"html": "<html>list</html>", "json": [{"url": "https://api/offers", "data": data}], "links": 1,
                "blocked": False, "page_closed": True, "headless": True}
    assert result == expected


def test_render_rejects_cookies_closes_popups_and_clicks_load_more(fake_playwright):
    pw = fake_playwright(buttons={"Odrzuć wszystkie", "Zamknij", "Load more"}, broken_buttons={"Reject all"})

    Browser().render("https://example.com", scrolls=2, capture_json=False, click_more=["Load more", "Show more"])

    result = pw.page.clicked
    expected = ["Odrzuć wszystkie", "Zamknij", "Load more", "Load more"]
    assert result == expected


def test_render_reports_a_verification_screen(fake_playwright):
    fake_playwright(html="<title>Just a moment...</title>")

    result = Browser().render("https://example.com", scrolls=0)["blocked"]
    expected = True
    assert result == expected


def test_the_browser_starts_once_and_close_releases_everything(fake_playwright):
    pw = fake_playwright()
    b = Browser()
    b.render("https://example.com/1", scrolls=0)
    b.render("https://example.com/2", scrolls=0)

    b.close()
    b.close()  # closing twice is harmless

    result = (pw.page.visited, pw.events, b._ctx)
    expected = (["https://example.com/1", "https://example.com/2"],
                ["context closed", "browser closed", "playwright stopped"], None)
    assert result == expected


def test_close_ignores_errors_from_playwright():
    class Broken:
        def close(self):
            raise RuntimeError("already closed")

        def stop(self):
            raise RuntimeError("already stopped")

    b = Browser()
    b._ctx, b._browser, b._pw = Broken(), Broken(), Broken()

    b.close()

    result = (b._ctx, b._browser, b._pw)
    expected = (None, None, None)
    assert result == expected


def test_a_missing_playwright_gives_a_clear_message(monkeypatch):
    monkeypatch.setitem(sys.modules, "playwright.sync_api", None)  # import -> ImportError

    with pytest.raises(RuntimeError, match="Playwright is missing"):
        Browser().render("https://example.com")
