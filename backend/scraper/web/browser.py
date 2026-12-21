"""Browser (Playwright/Chromium) for pages that show nothing without JavaScript
or block plain HTTP requests. Started lazily – only when needed."""
from __future__ import annotations

import json
import time
from typing import Optional

from scraper.web.net import UA, looks_like_challenge

# Collects links from the rendered page together with the heading and text of the offer "tile".
_LINKS_JS = r"""
() => {
  const out = [];
  const seen = new Set();
  for (const a of document.querySelectorAll('a[href]')) {
    const href = a.href;
    if (!href || seen.has(href)) continue;
    seen.add(href);
    const h = a.querySelector('h1,h2,h3,h4,[class*="title" i]');
    // climb up to the offer "tile", but not beyond a container holding several offers
    let card = a;
    for (let i = 0; i < 4 && card.parentElement; i++) {
      if ((card.innerText || '').length > 60) break;
      const p = card.parentElement;
      const heads = p.querySelectorAll('h1,h2,h3,h4').length;
      const hrefs = new Set([...p.querySelectorAll('a[href]')].map(x => x.href)).size;
      if (heads > 1 || hrefs > 3) break;
      card = p;
    }
    out.push({
      href,
      text: (a.innerText || '').trim().slice(0, 400),
      heading: h ? (h.innerText || '').trim().slice(0, 200) : '',
      card: (card.innerText || '').trim().slice(0, 600),
    });
  }
  return out;
}
"""

_REJECT_COOKIES = ["Odrzuć", "Odrzuć wszystkie", "Tylko niezbędne", "Tylko niezbędne pliki cookie",
                   "Reject all", "Reject", "Decline", "Only necessary", "Necessary only"]
_CLOSE_ONLY = ["Zamknij", "Close", "Nie teraz", "Not now", "Rozumiem"]


MAX_JSON_BYTES = 4_000_000


def is_json_response(resp) -> bool:
    return "json" in (resp.headers.get("content-type") or "") and resp.ok


def _capture(captured: list, resp) -> None:
    """Keeps a JSON answer the page received (bigger ones are skipped)."""
    body = resp.body()
    if len(body) < MAX_JSON_BYTES:
        captured.append({"url": resp.url, "data": json.loads(body)})


class Browser:
    def __init__(self, headless: bool = True):
        self.headless = headless
        self._pw = None
        self._browser = None
        self._ctx = None

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()

    def _start(self):
        if self._ctx:
            return
        try:
            from playwright.sync_api import sync_playwright
        except ImportError as e:
            raise RuntimeError("Playwright is missing – run the app with Docker (docker compose up -d --build) or install it: pip install playwright && playwright install chromium") from e
        self._pw = sync_playwright().start()
        self._browser = self._pw.chromium.launch(
            headless=self.headless, args=["--disable-blink-features=AutomationControlled"])
        self._ctx = self._browser.new_context(
            user_agent=UA, locale="pl-PL", timezone_id="Europe/Warsaw",
            viewport={"width": 1366, "height": 900})
        self._ctx.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>undefined})")

    def close(self):
        for obj in (self._ctx, self._browser):
            try:
                obj and obj.close()
            except Exception:
                pass
        try:
            self._pw and self._pw.stop()
        except Exception:
            pass
        self._pw = self._browser = self._ctx = None

    def render(self, url: str, *, scrolls: int = 3, wait_ms: int = 2500,
               capture_json: bool = True, click_more: Optional[list[str]] = None) -> dict:
        """Opens the page, scrolls, returns {'html', 'links', 'json', 'blocked'}."""
        self._start()
        page = self._ctx.new_page()
        captured: list = []

        def on_response(resp):
            try:
                if capture_json and is_json_response(resp):
                    _capture(captured, resp)
            except Exception:
                pass

        page.on("response", on_response)
        try:
            page.goto(url, wait_until="domcontentloaded", timeout=45000)
            page.wait_for_timeout(wait_ms)
            self._dismiss_popups(page)
            self._scroll(page, scrolls, click_more or [])
            html = page.content()
            links = page.evaluate(_LINKS_JS)
            return {"html": html, "links": links, "json": captured, "blocked": looks_like_challenge(html)}
        finally:
            page.close()

    def _scroll(self, page, scrolls: int, click_more: list[str]) -> None:
        """Scrolls down `scrolls` times, pressing a "show more" button after each scroll."""
        for _ in range(max(0, scrolls)):
            page.mouse.wheel(0, 4000)
            page.wait_for_timeout(900)
            self._click_more(page, click_more)

    @staticmethod
    def _click_more(page, labels: list[str]) -> None:
        for label in labels:
            try:
                btn = page.get_by_role("button", name=label)
                if btn.count() and btn.first.is_visible():
                    btn.first.click(timeout=2000)
                    page.wait_for_timeout(1200)
            except Exception:
                pass

    @staticmethod
    def _dismiss_popups(page):
        # First we try to REJECT cookies (the most private option), then close pop-ups.
        for label in _REJECT_COOKIES + _CLOSE_ONLY:
            try:
                btn = page.get_by_role("button", name=label, exact=True)
                if btn.count() and btn.first.is_visible():
                    btn.first.click(timeout=1500)
                    page.wait_for_timeout(400)
            except Exception:
                pass
        # If the banner still covers the page – just hide it (we do not accept).
        try:
            page.add_style_tag(content="#onetrust-banner-sdk,#onetrust-consent-sdk,.cookie-consent,"
                                       "[id*='cookie' i][class*='banner' i],[class*='cookie' i][class*='modal' i]"
                                       "{display:none!important}")
        except Exception:
            pass
        time.sleep(0.2)
