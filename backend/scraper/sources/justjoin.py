"""justjoin.it – the public JSON endpoint used by the site itself.
(api.justjoin.it does not work; a proxy on the same domain does: /api/candidate-api/)"""
from urllib.parse import quote

from scraper.web.generic import offers_from_links, walk
from scraper.parsing.models import Offer
from scraper.parsing.detect import normalize_level, detect_contracts, CONTRACT_LABELS
from scraper.parsing.salary import to_float
from scraper.parsing.textutil import iso
from scraper.web.net import Blocked
from .base import Source

API = "https://justjoin.it/api/candidate-api/offers"
PAGE = 100


class JustJoin(Source):
    key = "justjoin"
    name = "justjoin.it"

    def search(self, term: str) -> list[Offer]:
        try:
            return self._api(term)
        except Blocked as e:
            self.log(f"API blocked ({e}) – trying the browser")
            return self._browser(term)

    def _api(self, term: str) -> list[Offer]:
        out = []
        for page in range(self.max_pages):
            params = {"from": page * PAGE, "itemsCount": PAGE, "sortBy": "publishedAt",
                      "orderBy": "descending", "keywords": term, "keywordType": "any"}
            r = self.ctx.http.get(API, params=params, headers={"Accept": "application/json",
                                                               "Referer": "https://justjoin.it/"})
            data = r.json()
            rows = data.get("data") or []
            out += [o for o in (self.parse(x) for x in rows) if o]
            total = (data.get("meta") or {}).get("totalItems") or 0
            if len(rows) < PAGE or (page + 1) * PAGE >= total:
                break
        return out

    def _browser(self, term: str) -> list[Offer]:
        res = self.ctx.browser.render(f"https://justjoin.it/job-offers/all-locations?keyword={quote(term)}", scrolls=4)
        rows = [d for j in res["json"] for d in walk(j["data"]) if d.get("slug") and d.get("title")]
        offers = [o for o in (self.parse(x) for x in rows) if o]
        return offers or offers_from_links(res["links"], self.key, r"justjoin\.it/job-offer/")

    @staticmethod
    def parse(x: dict):
        slug = x.get("slug")
        if not slug or not x.get("title"):
            return None
        o = Offer(source="justjoin", title=x["title"], url=f"https://justjoin.it/job-offer/{slug}",
                  company=x.get("companyName") or "")
        locs = x.get("multilocation") or x.get("locations") or []
        cities = [l.get("city") for l in locs if isinstance(l, dict) and l.get("city")]
        o.location = ", ".join(dict.fromkeys(cities or [x.get("city") or ""]))[:120]
        wt = (x.get("workplaceType") or "").lower()
        o.remote = wt == "remote"
        o.work_mode = {"remote": "remote", "hybrid": "hybrid", "office": "office"}.get(wt, "")
        if o.remote:
            o.location = f"Zdalnie, {o.location}".strip(", ")
        o.level = normalize_level(x.get("experienceLevel") or "")
        o.published_at = iso(x.get("lastPublishedAt") or x.get("publishedAt"))
        o.tags = [s.get("name") if isinstance(s, dict) else str(s) for s in (x.get("requiredSkills") or [])]
        # Salary: take the amount in the employer's ORIGINAL currency, not the converted one
        ets = [e for e in (x.get("employmentTypes") or []) if isinstance(e, dict)]
        et = next((e for e in ets if e.get("currencySource") == "original"), ets[0] if ets else None)
        if et:
            lo = to_float(et.get("fromPerUnit")) or to_float(et.get("from"))
            hi = to_float(et.get("toPerUnit")) or to_float(et.get("to"))
            if lo or hi:
                o.salary_min, o.salary_max = lo or hi, hi
                o.salary_currency = (et.get("currency") or "PLN").upper()
                unit = (et.get("unit") or "month").lower() if et.get("fromPerUnit") else "month"
                o.salary_period = {"hour": "hour", "day": "day", "year": "year"}.get(unit, "month")
        # all employment types from the ad (UoP + B2B + zlecenie...), not just the first one
        o.contracts = detect_contracts(" | ".join(str(e.get("type") or "") for e in ets))
        o.tags[:0] = [CONTRACT_LABELS[c] for c in o.contracts]
        return o.finalize()
