"""Browser windows for the screenshots: dark theme, English, logged in as the demo account, offline except the panel."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import Browser, BrowserContext, Page, Route

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
from scraper.demo import seed  # noqa: E402

DESKTOP = dict(viewport={"width": 1280, "height": 1000}, device_scale_factor=1)
PHONE = dict(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)


def is_local(url: str) -> bool:
    return urlsplit(url).hostname in ("127.0.0.1", "localhost")


def _only_local(route: Route) -> None:
    """Nothing leaves this computer: a request to anywhere but the demo panel is dropped."""
    if is_local(route.request.url):
        route.continue_()
        return
    route.abort()


def new_context(browser: Browser, base: str, size: dict, **extra) -> BrowserContext:
    context = browser.new_context(base_url=base, color_scheme="dark", locale="en-GB", **size, **extra)
    context.route("**/*", _only_local)
    context.add_init_script("localStorage.setItem('jobs.language', 'en')")
    return context


def log_in(page: Page) -> None:
    page.goto("/login")
    page.get_by_label("E-mail").fill(seed.EMAIL)
    page.get_by_label("Password").fill(seed.PASSWORD)
    page.get_by_role("button", name="Log in").click()
    page.wait_for_url(lambda url: "/login" not in url)


def settle(page: Page, ms: int = 500) -> None:
    """Waits for the data and the animations, so a screenshot shows the finished view."""
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(ms)


def open_view(page: Page, path: str) -> None:
    page.goto(path)
    settle(page)


def scroll_to(page: Page, locator, offset: int = 16) -> None:
    """Puts the element at the top of the window (the screenshot then starts with it)."""
    locator.first.wait_for()
    top = locator.first.evaluate("el => el.getBoundingClientRect().top + window.scrollY")
    page.evaluate(f"window.scrollTo(0, {top} - {offset})")
    page.wait_for_timeout(300)


def toggle_filters(page: Page) -> None:
    """Opens or closes the filter panel (closed by default; the browser remembers it, so close what you open)."""
    page.get_by_role("button", name=re.compile(r"^Filters")).click()
    page.wait_for_timeout(300)


def more_action(page: Page, card, name: str) -> None:
    """Picks an item of an offer's "More actions" menu."""
    card.get_by_role("button", name="More actions").click()
    page.get_by_role("menuitem", name=name).click()
    settle(page)


_CHECK_STATUS = {"running": True, "phase": "alive", "current": "justjoin.it", "done": 9, "total": 23, "stats": {},
                 "alive": {"checked": 9, "dead": 1}, "finished": "", "started": "2026-12-16T10:00:00+00:00",
                 "log": ["10:00:00  Online check: checking 23 offers on 4 sites…", "10:00:12  justjoin.it: 9/23"]}


def fake_online_check(page: Page) -> None:
    """"Check this tab" shows its progress without opening a single job board (the demo links lead nowhere)."""
    body = json.dumps(_CHECK_STATUS)
    page.route("**/api/alive", lambda route: route.fulfill(content_type="application/json",
                                                           body=json.dumps({**_CHECK_STATUS, "started": True})))
    page.route("**/api/scrape/status", lambda route: route.fulfill(content_type="application/json", body=body))
