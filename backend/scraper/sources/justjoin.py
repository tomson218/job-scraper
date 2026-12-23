"""justjoin.it – the public JSON endpoint used by the site itself.
(api.justjoin.it does not work; a proxy on the same domain does: /api/candidate-api/)"""
from urllib.parse import quote

from scraper.web.generic import offers_from_links
from scraper.web.generic_json import walk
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
            r = self.ctx.http.get(API, params=_page_params(page, term), headers={"Accept": "application/json",
                                                                                 "Referer": "https://justjoin.it/"})
            data = r.json()
            rows = data.get("data") or []
            out += self._parsed(rows)
            if is_last_page(rows, page, data):
                break
        return out

    def _parsed(self, rows: list[dict]) -> list[Offer]:
        return [o for o in (self.parse(x) for x in rows) if o]

    def _browser(self, term: str) -> list[Offer]:
        res = self.ctx.browser.render(f"https://justjoin.it/job-offers/all-locations?keyword={quote(term)}", scrolls=4)
        offers = self._parsed(_json_rows(res))
        return offers or offers_from_links(res["links"], self.key, r"justjoin\.it/job-offer/")

    @staticmethod
    def parse(x: dict):
        if not has_slug_and_title(x):
            return None
        o = Offer(source="justjoin", title=x["title"], url=f"https://justjoin.it/job-offer/{x['slug']}",
                  company=x.get("companyName") or "")
        o.location = _location(x)
        _set_work_mode(o, x)
        o.level = normalize_level(x.get("experienceLevel") or "")
        o.published_at = iso(x.get("lastPublishedAt") or x.get("publishedAt"))
        o.tags = _tags(x)
        ets = _employment_types(x)
        # Salary: take the amount in the employer's ORIGINAL currency, not the converted one
        _set_salary(o, _salary_type(ets))
        # all employment types from the ad (UoP + B2B + zlecenie...), not just the first one
        o.contracts = _contracts(ets)
        o.tags[:0] = _contract_labels(o.contracts)
        return o.finalize()


WORK_MODES = {"remote": "remote", "hybrid": "hybrid", "office": "office"}
PERIODS = {"hour": "hour", "day": "day", "year": "year"}


def _page_params(page: int, term: str) -> dict:
    return {"from": page * PAGE, "itemsCount": PAGE, "sortBy": "publishedAt",
            "orderBy": "descending", "keywords": term, "keywordType": "any"}


def is_last_page(rows: list[dict], page: int, data: dict) -> bool:
    total = (data.get("meta") or {}).get("totalItems") or 0
    return len(rows) < PAGE or (page + 1) * PAGE >= total


def has_slug_and_title(x: dict) -> bool:
    return bool(x.get("slug")) and bool(x.get("title"))


def _json_rows(res: dict) -> list[dict]:
    """Offers from the JSON the page loaded."""
    return [d for j in res["json"] for d in walk(j["data"]) if has_slug_and_title(d)]


def is_city_entry(location: object) -> bool:
    return isinstance(location, dict) and bool(location.get("city"))


def _locations(x: dict) -> list:
    return x.get("multilocation") or x.get("locations") or []


def _cities(x: dict) -> list[str]:
    return [loc.get("city") for loc in _locations(x) if is_city_entry(loc)]


def _location(x: dict) -> str:
    return ", ".join(dict.fromkeys(_cities(x) or [x.get("city") or ""]))[:120]


def _set_work_mode(o: Offer, x: dict) -> None:
    workplace = (x.get("workplaceType") or "").lower()
    o.remote = workplace == "remote"
    o.work_mode = WORK_MODES.get(workplace, "")
    if o.remote:
        o.location = f"Zdalnie, {o.location}".strip(", ")


def _skill_name(skill: object) -> str:
    return skill.get("name") if isinstance(skill, dict) else str(skill)


def _tags(x: dict) -> list[str]:
    return [_skill_name(s) for s in (x.get("requiredSkills") or [])]


def _employment_types(x: dict) -> list[dict]:
    return [e for e in (x.get("employmentTypes") or []) if isinstance(e, dict)]


def is_original_currency(employment_type: dict) -> bool:
    return employment_type.get("currencySource") == "original"


def _salary_type(ets: list[dict]) -> dict | None:
    """The employment type with the amount in the employer's own currency (else the first one)."""
    return next((e for e in ets if is_original_currency(e)), ets[0] if ets else None)


def _amounts(et: dict) -> tuple[float | None, float | None]:
    lo = to_float(et.get("fromPerUnit")) or to_float(et.get("from"))
    hi = to_float(et.get("toPerUnit")) or to_float(et.get("to"))
    return lo, hi


def _period(et: dict) -> str:
    unit = (et.get("unit") or "month").lower() if et.get("fromPerUnit") else "month"
    return PERIODS.get(unit, "month")


def _apply_salary(o: Offer, et: dict, lo: float | None, hi: float | None) -> None:
    o.salary_min, o.salary_max = lo or hi, hi
    o.salary_currency = (et.get("currency") or "PLN").upper()
    o.salary_period = _period(et)


def _set_salary(o: Offer, et: dict | None) -> None:
    if not et:
        return
    lo, hi = _amounts(et)
    if lo or hi:
        _apply_salary(o, et, lo, hi)


def _contracts(ets: list[dict]) -> list[str]:
    return detect_contracts(" | ".join(str(e.get("type") or "") for e in ets))


def _contract_labels(contracts: list[str]) -> list[str]:
    return [CONTRACT_LABELS[c] for c in contracts]
