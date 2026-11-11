"""OLX praca – publiczne REST API olx.pl/api/v1/offers (kategoria 4 = Praca).

Co poprawione względem pierwszej wersji (powody "sypania się" odświeżania):
* ten sam anons przychodził raz jako /d/oferta/..., raz jako /oferta/... (+ ";promoted") – każde
  odświeżenie dodawało go jako NOWĄ ofertę; adres jest teraz ujednolicany (models.canonical_url),
* data publikacji brana z created_time – last_refresh_time zmienia się przy każdym "podbiciu"
  ogłoszenia i stare oferty wskakiwały na górę jako najnowsze,
* HTTP 400 na dalszej stronie (koniec wyników / limit offsetu) kończy stronicowanie zamiast
  liczyć się jako błąd frazy; na pierwszej stronie ponawiamy zapytanie bez dodatkowych parametrów,
* blokada (403/429) przełącza na przeglądarkę i stronę wyników olx.pl/praca/q-.../ zamiast
  zrywać cały portal po 3 frazach,
* parametry ogłoszenia mogą mieć wartość jako listę – wcześniej były pomijane.
"""
import json
import re
from urllib.parse import quote

import requests

from ..generic import offers_from_links, walk
from ..models import Offer, iso, to_float, clean
from ..net import Blocked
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
                self.log(f"API zablokowane ({e}) – dalsze frazy przez przeglądarkę")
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
                    self.log("API odrzuciło parametry sortowania – ponawiam w prostszej formie")
                    self._simple_params = True
                    return self._api(term)
                if code in (400, 404) and page > 0:
                    break           # koniec wyników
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
            raise Blocked("OLX pokazał ekran weryfikacji – włącz „Pokazuj okno przeglądarki” w ustawieniach")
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
        # created_time = kiedy ogłoszenie powstało; last_refresh_time zmienia się przy każdym "podbiciu"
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
    """OLX trzyma dane listy w window.__PRERENDERED_STATE__ = "<JSON jako string>"."""
    m = re.search(r"window\.__PRERENDERED_STATE__\s*=\s*(\"(?:[^\"\\]|\\.)*\")", html or "", re.S)
    if not m:
        return None
    try:
        return json.loads(json.loads(m.group(1)))
    except (json.JSONDecodeError, TypeError):
        return None
