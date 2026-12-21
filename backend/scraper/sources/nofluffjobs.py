"""nofluffjobs – public search API (/api/search/posting).
The home page is sometimes behind Cloudflare, the API usually is not."""
from urllib.parse import quote

from scraper.web.generic import offers_from_links
from scraper.web.generic_json import walk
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
        rows, start = self._first_rows(term)
        if self._body_variant is None:
            self.log("the API does not filter by phrase – using the browser")
            return self._browser(term)
        rows += self._more_rows(term, start)
        return self._parsed(rows)

    def _first_rows(self, term: str) -> tuple[list[dict], int]:
        """(rows already fetched, the next page) – the first phrase also finds out which query format filters."""
        if self._body_variant is not None:
            return [], 1
        return self._detect_variant(term), 2

    def _detect_variant(self, term: str) -> list[dict]:
        """Tries the query formats until one actually filters the results; returns its first page."""
        for name, body in self._bodies(term, 1):
            first = self._try_post(body)
            if first is None:
                continue
            if self._filtered_ratio(first, term) >= 0.3:
                self._body_variant = name
                return first
        return []

    def _try_post(self, body: dict) -> list[dict] | None:
        """The first page, or None when this query format fails (a block still stops the board)."""
        try:
            return self._post(body, 1)
        except Blocked:
            raise
        except Exception:
            return None

    def _more_rows(self, term: str, start: int) -> list[dict]:
        rows: list[dict] = []
        for page in range(start, self.max_pages + 1):
            got = self._post(dict(self._bodies(term, page))[self._body_variant], page)
            rows += got
            if len(got) < PAGE_SIZE:
                break
        return rows

    def _parsed(self, rows: list[dict]) -> list[Offer]:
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
        offers = self._parsed(_json_rows(res))
        return offers or offers_from_links(res["links"], self.key, r"nofluffjobs\.com/(pl/)?job/")

    @staticmethod
    def parse(p: dict):
        slug, title = p.get("url"), p.get("title")
        if not slug or not title:
            return None
        o = Offer(source="nofluffjobs", title=title, url=f"https://nofluffjobs.com/pl/job/{slug}",
                  company=p.get("name") or "")
        _set_place(o, p)
        _set_salary(o, p.get("salary") or {})
        o.level = normalize_level(_seniority(p))
        o.published_at = iso(p.get("renewed") or p.get("posted"))
        o.tags += _extra_tags(p)
        return o.finalize()


def is_posting(d: dict) -> bool:
    return bool(d.get("url")) and bool(d.get("title")) and "name" in d


def _json_rows(res: dict) -> list[dict]:
    """Postings from the JSON the page loaded."""
    return [d for j in res["json"] for d in walk(j["data"]) if is_posting(d)]


def _location_of(p: dict) -> dict:
    return p.get("location") or {}


def is_city_place(place: object) -> bool:
    return isinstance(place, dict) and bool(place.get("city")) and place.get("city") != "Remote"


def _cities(p: dict) -> list[str]:
    places = _location_of(p).get("places") or []
    return [place.get("city") for place in places if is_city_place(place)]


def is_fully_remote(p: dict) -> bool:
    return bool(_location_of(p).get("fullyRemote") or p.get("fullyRemote"))


def _set_place(o: Offer, p: dict) -> None:
    o.remote = is_fully_remote(p)
    o.location = ", ".join(dict.fromkeys(_cities(p)))[:120]
    if o.remote:
        o.location = f"Zdalnie, {o.location}".strip(", ")


def _set_salary(o: Offer, sal: dict) -> None:
    o.salary_min, o.salary_max = to_float(sal.get("from")), to_float(sal.get("to"))
    if o.salary_min or o.salary_max:
        o.salary_currency = (sal.get("currency") or "PLN").upper()
        o.salary_period = "month"
        if sal.get("type"):
            o.tags.append(str(sal["type"]).upper().replace("PERMANENT", "UoP"))


def _seniority(p: dict) -> str:
    sen = p.get("seniority") or []
    return " ".join(sen) if isinstance(sen, list) else str(sen)


def _extra_tags(p: dict) -> list[str]:
    return [str(t) for t in (p.get("technology"), p.get("category")) if t]
