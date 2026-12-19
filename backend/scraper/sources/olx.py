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

from scraper.web.generic import offers_from_links, walk
from scraper.parsing.models import Offer
from scraper.parsing.salary import to_float
from scraper.parsing.textutil import iso, clean
from scraper.web.net import Blocked
from .base import Source

API = "https://www.olx.pl/api/v1/offers/"
LIMIT = 40
LINK_RX = r"olx\.pl/(d/)?oferta/praca/"
#: parameters whose labels become tags
TAG_KEYS = ("type", "agreement", "contract", "workplace", "remote")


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
    def parse(x: dict):
        if not has_url_and_title(x):
            return None
        o = Offer(source="olx", title=x["title"], url=x["url"], company=_company(x))
        _set_location(o, x.get("location") or {})
        for p in _param_dicts(x):
            _apply_param(o, p)
        # created_time = when the ad was created; last_refresh_time changes on every "bump"
        o.published_at = iso(_created(x))
        return o.finalize()


def is_scalar_label(lab) -> bool:
    return bool(lab) and not isinstance(lab, (dict, list))


def _dict_label(val: dict) -> list[str]:
    lab = val.get("label") or val.get("value")
    return [str(lab)] if is_scalar_label(lab) else []


def _list_labels(val: list) -> list[str]:
    return [label for v in val for label in _labels(v)]


def _str_label(val: str) -> list[str]:
    return [val] if val else []


#: (type of a parameter value, how to read its labels)
_LABEL_READERS = ((dict, _dict_label), (list, _list_labels), (str, _str_label))


def _labels(val) -> list[str]:
    for kind, read in _LABEL_READERS:
        if isinstance(val, kind):
            return read(val)
    return []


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


def has_url_and_title(x: dict) -> bool:
    return bool(x.get("url")) and bool(x.get("title"))


def _company(x: dict) -> str:
    user = x.get("user") or {}
    return clean(user.get("company_name") or user.get("name") or x.get("companyName") or "")


def _named(loc: dict, key: str, flat_key: str):
    """loc[key]["name"] when it is an object, else loc[flat_key]."""
    return (loc.get(key) or {}).get("name") if isinstance(loc.get(key), dict) else loc.get(flat_key)


def _set_location(o: Offer, loc) -> None:
    if isinstance(loc, dict):
        o.location = ", ".join(filter(None, [_named(loc, "city", "cityName"), _named(loc, "region", "regionName")]))


def _param_dicts(x: dict) -> list[dict]:
    return [p for p in (x.get("params") or []) if isinstance(p, dict)]


def is_salary_param(key: str, val) -> bool:
    return key == "salary" and isinstance(val, dict)


def _period(val: dict) -> str:
    typ = str(val.get("type") or "").lower()
    return "hour" if "hour" in typ else "month"


def _set_salary(o: Offer, val: dict) -> None:
    o.salary_min, o.salary_max = to_float(val.get("from")), to_float(val.get("to"))
    if o.salary_min or o.salary_max:
        o.salary_currency = (val.get("currency") or "PLN").upper()
        o.salary_period = _period(val)


def _apply_labels(o: Offer, key: str, labels: list[str]) -> None:
    for label in labels:
        if "zdal" in label.lower():
            o.remote = True
        if key in TAG_KEYS:
            o.tags.append(label)


def _apply_param(o: Offer, p: dict) -> None:
    key, val = str(p.get("key") or ""), p.get("value")
    if is_salary_param(key, val):
        _set_salary(o, val)
        return
    _apply_labels(o, key, _labels(val) or _labels(p.get("normalizedValue")))


def _created(x: dict):
    return x.get("created_time") or x.get("createdTime") or x.get("last_refresh_time")
