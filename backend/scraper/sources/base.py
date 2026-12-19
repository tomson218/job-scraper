"""Shared base for job board adapters."""
from __future__ import annotations

from typing import Callable, Optional

import requests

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
                out.extend(self._search_entry(entry))
                errors_in_row = 0
            except Exception as e:  # one bad result does not spoil the whole board
                errors_in_row += 1
                self._on_error(e, entry, errors_in_row, out)
        return out

    def _search_entry(self, entry: str) -> list[Offer]:
        term = self.search_term(entry)
        got, is_cached = self.ctx.cache.search(self.key, term, self.max_pages, lambda: self.search(term))
        self.tag(got, entry)
        self.log(f"\"{term}\": {len(got)} offers" + (" (from the cache)" if is_cached else ""))
        return got

    def _on_error(self, e: Exception, entry: str, errors_in_row: int, out: list[Offer]) -> None:
        """Logs a phrase that failed; raises when there is no point in asking about further phrases."""
        msg = short_error(e)
        self.log(f"\"{self.search_term(entry)}\": error – {msg}")
        if is_fatal(e, errors_in_row, out):
            raise FatalSourceError(msg) from e

    def search(self, term: str) -> list[Offer]:
        raise NotImplementedError


class FatalSourceError(Exception):
    """Error after which there is no point in querying further phrases (e.g. a permanent block)."""
    fatal = True


def is_fatal(e: Exception, errors_in_row: int, out: list[Offer]) -> bool:
    """A permanent block, or three errors in a row before anything was found."""
    return getattr(e, "fatal", False) or (errors_in_row >= 3 and not out)


def _host(e: Exception) -> str:
    url = getattr(getattr(e, "request", None), "url", "") or ""
    return url.split("/")[2] if url.count("/") >= 2 else "serwerem"


def is_connection_error(e: Exception) -> bool:
    return isinstance(e, requests.exceptions.ConnectionError)


def is_timeout(e: Exception) -> bool:
    return isinstance(e, requests.exceptions.Timeout)


def is_http_error(e: Exception) -> bool:
    return isinstance(e, requests.exceptions.HTTPError) and e.response is not None


def is_not_json(e: Exception) -> bool:
    return isinstance(e, ValueError) and "JSON" in str(e)


#: (kind of error, its short description) – the first match decides
_ERROR_TEXTS: tuple[tuple[Callable[[Exception], bool], Callable[[Exception], str]], ...] = (
    (is_connection_error, lambda e: f"no connection to {_host(e)} (internet / firewall / proxy?)"),
    (is_timeout, lambda e: "przekroczony czas odpowiedzi"),
    (is_http_error, lambda e: f"HTTP {e.response.status_code}"),
    (is_not_json, lambda e: "the answer is not JSON (did the job board change its API?)"),
)


def short_error(e: Exception) -> str:
    """Readable, short error description instead of a requests exception stack."""
    for matches, describe in _ERROR_TEXTS:
        if matches(e):
            return describe(e)
    return str(e)[:200] or type(e).__name__


def has_href(link) -> bool:
    """A link element with a target."""
    return link is not None and bool(link.get("href"))


def absolute(href: str, base: str) -> str:
    return href if href.startswith("http") else base + href


def first(*vals) -> Optional[str]:
    for v in vals:
        if v:
            return v
    return None
