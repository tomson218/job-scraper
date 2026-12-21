"""OLX praca – public REST API olx.pl/api/v1/offers (category 4 = Praca).

What was fixed compared to the first version (why refreshing "fell apart"):
* the same ad came once as /d/oferta/..., once as /oferta/... (+ ";promoted") – every
  refresh added it as a NEW offer; the URL is now normalised (textutil.canonical_url),
* the publication date is taken from created_time – last_refresh_time changes on every "bump"
  of the ad and old offers jumped to the top as the newest,
* HTTP 400 on a later page (end of results / offset limit) ends pagination instead of
  counting as a phrase error; on the first page we retry the request without extra parameters,
* a block (403/429) switches to the browser and the results page olx.pl/praca/q-.../ instead of
  dropping the whole board after 3 phrases,
* ad parameters may have a list as their value – previously they were skipped.
"""
import json
import re
from urllib.parse import quote

import requests

from scraper.web.generic import offers_from_links
from scraper.web.generic_json import walk
from scraper.parsing.models import Offer
from scraper.web.net import Blocked
from scraper.sources.olx_offer import parse_offer
from .base import Source

API = "https://www.olx.pl/api/v1/offers/"
LIMIT = 40
LINK_RX = r"olx\.pl/(d/)?oferta/praca/"


class _SimplerParams(Exception):
    """The API rejected the sort parameters – the search starts again without them."""


class Olx(Source):
    key = "olx"
    name = "OLX praca"

    def __init__(self, ctx):
        super().__init__(ctx)
        self._use_browser = False
        self._simple_params = False

    def search(self, term: str) -> list[Offer]:
        if not self._use_browser:
            try:
                return self._api(term)
            except Blocked as e:
                self.log(f"API blocked ({e}) – further phrases through the browser")
                self._use_browser = True
        return self._browser(term)

    def _params(self, term: str, page: int) -> dict:
        p = {"offset": page * LIMIT, "limit": LIMIT, "category_id": 4, "query": term}
        if not self._simple_params:
            p.update({"sort_by": "created_at:desc", "filter_refiners": "spell_checker"})
        return p

    def _api(self, term: str) -> list[Offer]:
        try:
            return self._api_pages(term)
        except _SimplerParams:
            return self._api(term)

    def _api_pages(self, term: str) -> list[Offer]:
        out: dict[str, Offer] = {}
        for page in range(self.max_pages):
            r = self._get_page(term, page)
            if r is None:
                break           # end of results
            data = _json(r)
            rows = _rows(data)
            self._add_parsed(out, rows)
            if is_last_page(rows, data):
                break
        return list(out.values())

    def _get_page(self, term: str, page: int):
        """The response, or None at the end of the results."""
        try:
            return self.ctx.http.get(API, params=self._params(term, page), headers={"Accept": "application/json"})
        except requests.HTTPError as e:
            self._check_page_error(e, page)
            return None

    def _check_page_error(self, e: requests.HTTPError, page: int) -> None:
        """Raises, unless the error just means the end of the results."""
        code = _status(e)
        if self._is_sort_rejected(code, page):
            self.log("the API rejected the sort parameters – retrying in a simpler form")
            self._simple_params = True
            raise _SimplerParams from e
        if not is_end_of_results(code, page):
            raise e

    def _is_sort_rejected(self, code: int, page: int) -> bool:
        return code == 400 and page == 0 and not self._simple_params

    def _add_parsed(self, out: dict[str, Offer], rows: list[dict]) -> None:
        for o in (self.parse(x) for x in rows):
            if o:
                out.setdefault(o.url, o)

    def _browser(self, term: str) -> list[Offer]:
        slug = re.sub(r"\s+", "-", term.strip().lower())
        res = self.ctx.browser.render(f"https://www.olx.pl/praca/q-{quote(slug)}/", scrolls=3)
        if res["blocked"]:
            raise Blocked("OLX showed a verification screen – turn on \"Show the browser window\" in Settings")
        offers: dict[str, Offer] = {}
        self._add_parsed(offers, _browser_rows(res))
        if not offers:
            _add_links(offers, offers_from_links(res["links"], self.key, LINK_RX))
        return list(offers.values())

    @staticmethod
    def parse(x: dict) -> Offer | None:
        return parse_offer(x)


def prerendered_state(html: str):
    """OLX keeps the list data in window.__PRERENDERED_STATE__ = "<JSON as a string>"."""
    m = re.search(r"window\.__PRERENDERED_STATE__\s*=\s*(\"(?:[^\"\\]|\\.)*\")", html or "", re.S)
    if not m:
        return None
    try:
        return json.loads(json.loads(m.group(1)))
    except (json.JSONDecodeError, TypeError):
        return None


def _status(e: requests.HTTPError) -> int:
    return e.response.status_code if e.response is not None else 0


def is_end_of_results(code: int, page: int) -> bool:
    """HTTP 400 / 404 on a later page = end of results / offset limit."""
    return code in (400, 404) and page > 0


def _json(r) -> dict:
    data = r.json() if r.content else {}
    if isinstance(data, dict) and data.get("error"):
        raise ValueError(f"OLX API: {str(data['error'])[:150]}")
    return data


def _rows(data) -> list[dict]:
    return (data or {}).get("data") or []


def is_last_page(rows: list[dict], data) -> bool:
    return len(rows) < LIMIT or not ((data.get("links") or {}).get("next"))


def is_offer_row(d: dict) -> bool:
    return bool(d.get("title")) and isinstance(d.get("url"), str) and "/oferta/" in d["url"]


def _offer_rows(data) -> list[dict]:
    return [d for d in walk(data) if is_offer_row(d)]


def _browser_rows(res: dict) -> list[dict]:
    """Ads from the prerendered state of the page, then from the JSON it loaded."""
    state = prerendered_state(res["html"])
    rows = _offer_rows(state) if state else []
    for j in res["json"]:
        rows += _offer_rows(j["data"])
    return rows


def _add_links(offers: dict[str, Offer], found: list[Offer]) -> None:
    for o in found:
        offers.setdefault(o.finalize().url, o)
