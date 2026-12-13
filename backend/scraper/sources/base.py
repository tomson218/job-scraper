"""Shared base for job board adapters."""
from __future__ import annotations

from typing import Callable, Optional

from scraper.storage import cache
from scraper.settings.config import keyword_variants, keyword_label
from scraper.parsing.models import Offer
from scraper.web.net import Http


class Context:
    """What every adapter gets: HTTP, browser (lazy), configuration, log, the optional Redis cache."""

    def __init__(self, cfg: dict, log: Callable[[str], None], should_stop: Callable[[], bool]):
        self.cfg = cfg
        self.log = log
        self.should_stop = should_stop
        self.http = Http(tuple(cfg.get("delay_seconds", (1.5, 3.5))))
        self.cache = cache.get()
        self._browser = None

    @property
    def browser(self):
        if self._browser is None:
            from scraper.web.browser import Browser
            from scraper.settings.config import FORCE_HEADLESS
            self._browser = Browser(headless=FORCE_HEADLESS or self.cfg.get("headless", True))
        return self._browser

    def close(self):
        if self._browser is not None:
            self._browser.close()
            self._browser = None


class Source:
    key = ""
    name = ""
    #: True = the board has no search we can call – we fetch the list and filter locally
    local_filter = False

    def __init__(self, ctx: Context):
        self.ctx = ctx
        self.cfg = ctx.cfg["sources"].get(self.key, {})
        self.max_pages = max(1, int(ctx.cfg.get("max_pages", 2)))

    # -- helpers
    def log(self, msg: str):
        self.ctx.log(f"[{self.name}] {msg}")

    @property
    def keywords(self) -> list[str]:
        return self.ctx.cfg.get("keywords", [])

    @staticmethod
    def search_term(entry: str) -> str:
        return keyword_variants(entry)[0] if keyword_variants(entry) else entry

    @staticmethod
    def label(entry: str) -> str:
        return keyword_label(entry)

    def tag(self, offers: list[Offer], entry: str) -> list[Offer]:
        lab = self.label(entry)
        for o in offers:
            if lab not in o.keywords:
                o.keywords.append(lab)
        return offers

    # -- to override
    def fetch(self) -> list[Offer]:
        out: list[Offer] = []
        errors_in_row = 0
        for entry in self.keywords:
            if self.ctx.should_stop():
                break
            try:
                term = self.search_term(entry)
                got, is_cached = self.ctx.cache.search(self.key, term, self.max_pages, lambda: self.search(term))
                self.tag(got, entry)
                self.log(f"\"{term}\": {len(got)} offers" + (" (from the cache)" if is_cached else ""))
                out.extend(got)
                errors_in_row = 0
            except Exception as e:  # one bad result does not spoil the whole board
                msg = short_error(e)
                self.log(f"\"{self.search_term(entry)}\": error – {msg}")
                errors_in_row += 1
                if getattr(e, "fatal", False) or (errors_in_row >= 3 and not out):
                    raise FatalSourceError(msg) from e
        return out

    def search(self, term: str) -> list[Offer]:
        raise NotImplementedError


class FatalSourceError(Exception):
    """Error after which there is no point in querying further phrases (e.g. a permanent block)."""
    fatal = True


def short_error(e: Exception) -> str:
    """Readable, short error description instead of a requests exception stack."""
    import requests
    if isinstance(e, requests.exceptions.ConnectionError):
        host = getattr(getattr(e, "request", None), "url", "") or ""
        host = host.split("/")[2] if host.count("/") >= 2 else "serwerem"
        return f"no connection to {host} (internet / firewall / proxy?)"
    if isinstance(e, requests.exceptions.Timeout):
        return "przekroczony czas odpowiedzi"
    if isinstance(e, requests.exceptions.HTTPError) and e.response is not None:
        return f"HTTP {e.response.status_code}"
    if isinstance(e, ValueError) and "JSON" in str(e):
        return "the answer is not JSON (did the job board change its API?)"
    return str(e)[:200] or type(e).__name__


def first(*vals) -> Optional[str]:
    for v in vals:
        if v:
            return v
    return None
