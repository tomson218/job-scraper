"""nofluffjobs – public search API (/api/search/posting).
The home page is sometimes behind Cloudflare, the API usually is not."""
from urllib.parse import quote

from scraper.web.generic import offers_from_links, walk
from scraper.parsing.models import Offer
from scraper.parsing.detect import normalize_level, match_keywords
from scraper.parsing.salary import to_float
from scraper.parsing.textutil import iso
from scraper.web.net import Blocked
from .base import Source

API = "https://nofluffjobs.com/api/search/posting"
PAGE_SIZE = 50


class NoFluffJobs(Source):
    key = "nofluffjobs"
    name = "nofluffjobs"

    def __init__(self, ctx):
        super().__init__(ctx)
        self._body_variant = None  # which query format works – determined on the first phrase

    @staticmethod
    def _bodies(term: str, page: int):
        yield "rawSearch", {"rawSearch": term, "page": page, "pageSize": PAGE_SIZE}
        yield "keyword", {"criteriaSearch": {"keyword": [term]}, "page": page, "pageSize": PAGE_SIZE}
        yield "requirement", {"criteriaSearch": {"requirement": [term]}, "page": page, "pageSize": PAGE_SIZE}

    def _post(self, body: dict, page: int) -> list[dict]:
        params = {"page": page, "pageSize": PAGE_SIZE, "salaryCurrency": "PLN", "salaryPeriod": "month",
                  "region": "pl", "language": "pl-PL"}
        r = self.ctx.http.post_json(API, body, params=params, headers={"Referer": "https://nofluffjobs.com/pl"})
        return (r.json() or {}).get("postings") or []

    def search(self, term: str) -> list[Offer]:
        try:
            return self._api(term)
        except Blocked as e:
            self.log(f"API blocked ({e}) – trying the browser")
            return self._browser(term)

    def _api(self, term: str) -> list[Offer]:
        rows: list[dict] = []
        # 1) determine which query format actually filters the results
        if self._body_variant is None:
            for name, body in self._bodies(term, 1):
                try:
                    first = self._post(body, 1)
                except Blocked:
                    raise
                except Exception:
                    continue
                if self._filtered_ratio(first, term) >= 0.3:
                    self._body_variant = name
                    rows += first
                    break
            if self._body_variant is None:
                self.log("the API does not filter by phrase – using the browser")
                return self._browser(term)
            start = 2
        else:
            start = 1
        # 2) further pages
        for page in range(start, self.max_pages + 1):
            body = dict(self._bodies(term, page))[self._body_variant]
            got = self._post(body, page)
            rows += got
            if len(got) < PAGE_SIZE:
                break
        return [o for o in (self.parse(p) for p in rows) if o]

    @staticmethod
    def _filtered_ratio(postings: list[dict], term: str) -> float:
        if not postings:
            return 1.0  # 0 results also means the filter worked
        hits = sum(1 for p in postings if match_keywords(
            f"{p.get('title','')} {p.get('technology','')} {p.get('category','')}", [term]))
        return hits / len(postings)

    def _browser(self, term: str) -> list[Offer]:
        res = self.ctx.browser.render(f"https://nofluffjobs.com/pl/?criteria=keyword%3D{quote(term)}", scrolls=4,
                                      click_more=["Pokaż kolejne oferty", "Show more offers", "Załaduj więcej"])
        rows = [d for j in res["json"] for d in walk(j["data"]) if d.get("url") and d.get("title") and "name" in d]
        offers = [o for o in (self.parse(p) for p in rows) if o]
        return offers or offers_from_links(res["links"], self.key, r"nofluffjobs\.com/(pl/)?job/")

    @staticmethod
    def parse(p: dict):
        slug, title = p.get("url"), p.get("title")
        if not slug or not title:
            return None
        o = Offer(source="nofluffjobs", title=title, url=f"https://nofluffjobs.com/pl/job/{slug}",
                  company=p.get("name") or "")
        places = ((p.get("location") or {}).get("places") or [])
        cities = [pl.get("city") for pl in places if isinstance(pl, dict) and pl.get("city") and pl.get("city") != "Remote"]
        o.remote = bool((p.get("location") or {}).get("fullyRemote") or p.get("fullyRemote"))
        o.location = ", ".join(dict.fromkeys(cities))[:120]
        if o.remote:
            o.location = f"Zdalnie, {o.location}".strip(", ")
        sal = p.get("salary") or {}
        o.salary_min, o.salary_max = to_float(sal.get("from")), to_float(sal.get("to"))
        if o.salary_min or o.salary_max:
            o.salary_currency = (sal.get("currency") or "PLN").upper()
            o.salary_period = "month"
            if sal.get("type"):
                o.tags.append(str(sal["type"]).upper().replace("PERMANENT", "UoP"))
        sen = p.get("seniority") or []
        o.level = normalize_level(" ".join(sen) if isinstance(sen, list) else str(sen))
        o.published_at = iso(p.get("renewed") or p.get("posted"))
        for t in (p.get("technology"), p.get("category")):
            if t:
                o.tags.append(str(t))
        return o.finalize()
