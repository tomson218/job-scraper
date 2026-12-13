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
        out: dict[str, Offer] = {}
        for page in range(self.max_pages):
            try:
                r = self.ctx.http.get(API, params=self._params(term, page), headers={"Accept": "application/json"})
            except requests.HTTPError as e:
                code = e.response.status_code if e.response is not None else 0
                if code == 400 and page == 0 and not self._simple_params:
                    self.log("the API rejected the sort parameters – retrying in a simpler form")
                    self._simple_params = True
                    return self._api(term)
                if code in (400, 404) and page > 0:
                    break           # end of results
                raise
            data = r.json() if r.content else {}
            if isinstance(data, dict) and data.get("error"):
                raise ValueError(f"OLX API: {str(data['error'])[:150]}")
            rows = (data or {}).get("data") or []
            for o in (self.parse(x) for x in rows):
                if o:
                    out.setdefault(o.url, o)
            if len(rows) < LIMIT or not ((data.get("links") or {}).get("next")):
                break
        return list(out.values())

    def _browser(self, term: str) -> list[Offer]:
        slug = re.sub(r"\s+", "-", term.strip().lower())
        res = self.ctx.browser.render(f"https://www.olx.pl/praca/q-{quote(slug)}/", scrolls=3)
        if res["blocked"]:
            raise Blocked("OLX showed a verification screen – turn on \"Show the browser window\" in Settings")
        rows = []
        state = prerendered_state(res["html"])
        if state:
            rows = [d for d in walk(state) if d.get("title") and isinstance(d.get("url"), str) and "/oferta/" in d["url"]]
        for j in res["json"]:
            rows += [d for d in walk(j["data"]) if d.get("title") and isinstance(d.get("url"), str) and "/oferta/" in d["url"]]
        offers: dict[str, Offer] = {}
        for x in rows:
            o = self.parse(x)
            if o:
                offers.setdefault(o.url, o)
        if not offers:
            for o in offers_from_links(res["links"], self.key, LINK_RX):
                offers.setdefault(o.finalize().url, o)
        return list(offers.values())

    @staticmethod
    def parse(x: dict):
        if not x.get("url") or not x.get("title"):
            return None
        user = x.get("user") or {}
        o = Offer(source="olx", title=x["title"], url=x["url"],
                  company=clean(user.get("company_name") or user.get("name") or x.get("companyName") or ""))
        loc = x.get("location") or {}
        if isinstance(loc, dict):
            city = (loc.get("city") or {}).get("name") if isinstance(loc.get("city"), dict) else loc.get("cityName")
            region = (loc.get("region") or {}).get("name") if isinstance(loc.get("region"), dict) else loc.get("regionName")
            o.location = ", ".join(filter(None, [city, region]))
        for p in x.get("params") or []:
            if not isinstance(p, dict):
                continue
            key, val = str(p.get("key") or ""), p.get("value")
            if key == "salary" and isinstance(val, dict):
                o.salary_min, o.salary_max = to_float(val.get("from")), to_float(val.get("to"))
                if o.salary_min or o.salary_max:
                    o.salary_currency = (val.get("currency") or "PLN").upper()
                    typ = str(val.get("type") or "").lower()
                    o.salary_period = "hour" if "hour" in typ else "month"
                continue
            labels = _labels(val) or _labels(p.get("normalizedValue"))
            for label in labels:
                if "zdal" in label.lower():
                    o.remote = True
                if key in ("type", "agreement", "contract", "workplace", "remote"):
                    o.tags.append(label)
        # created_time = when the ad was created; last_refresh_time changes on every "bump"
        o.published_at = iso(x.get("created_time") or x.get("createdTime") or x.get("last_refresh_time"))
        return o.finalize()


def _labels(val) -> list[str]:
    if isinstance(val, dict):
        lab = val.get("label") or val.get("value")
        return [str(lab)] if lab and not isinstance(lab, (dict, list)) else []
    if isinstance(val, list):
        return [l for v in val for l in _labels(v)]
    if isinstance(val, str) and val:
        return [val]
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
