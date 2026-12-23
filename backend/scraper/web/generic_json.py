"""Generic offer extraction from any JSON (an API answer or the state embedded in a page): every dict that looks
like an offer – a title, a link and usually a company – becomes an Offer."""
from __future__ import annotations

from typing import Callable, Iterator, Optional

from scraper.parsing.models import Offer
from scraper.parsing.salary import to_float
from scraper.parsing.textutil import clean, iso


# ---------------------------------------------------------------- JSON
def walk(obj) -> Iterator[dict]:
    """Walks the JSON recursively and returns all dictionaries."""
    stack = [obj]
    while stack:
        cur = stack.pop()
        if isinstance(cur, dict):
            yield cur
            stack.extend(cur.values())
        elif isinstance(cur, list):
            stack.extend(cur)


_TITLE_KEYS = ("jobTitle", "title", "positionName", "position", "name")


_COMPANY_KEYS = ("companyName", "company_name", "employerName", "employer", "company", "companyDisplayName")


_URL_KEYS = ("offerAbsoluteUri", "offerUrl", "absoluteUrl", "url", "link", "href", "offerUrlName", "slug")


def _pick(d: dict, keys) -> object:
    for k in keys:
        v = d.get(k)
        if v not in (None, "", [], {}):
            return v
    return None


def is_title_text(title: object) -> bool:
    return isinstance(title, str) and 3 < len(title) < 160


def _json_title(d: dict) -> str | None:
    title = _pick(d, _TITLE_KEYS)
    return title if is_title_text(title) else None


def _json_company(d: dict) -> object:
    company = _pick(d, _COMPANY_KEYS)
    if isinstance(company, dict):
        return _pick(company, ("name", "displayName", "companyName"))
    return company


def is_company_ok(company: object, require_company: bool) -> bool:
    return not require_company or isinstance(company, str)


def _json_url(d: dict, url_builder: Callable[[dict, str], Optional[str]]) -> Optional[str]:
    raw_url = _pick(d, _URL_KEYS)
    return url_builder(d, raw_url if isinstance(raw_url, str) else "")


def _currency(sal: dict) -> str:
    return (sal.get("currency") or "PLN").upper() if isinstance(sal.get("currency"), str) else "PLN"


def _set_salary_range(o: Offer, sal: dict) -> None:
    o.salary_min, o.salary_max = to_float(sal.get("from") or sal.get("min")), to_float(sal.get("to") or sal.get("max"))
    o.salary_currency = _currency(sal)


def _set_salary(o: Offer, sal: object) -> None:
    """The salary as text ("10 000 – 15 000 zł") or as {from, to, currency}."""
    if isinstance(sal, str):
        _set_salary_text(o, sal)
    elif isinstance(sal, dict):
        _set_salary_range(o, sal)


def _json_offer(d: dict, source: str, title: str, company: object, url: str) -> Offer:
    o = Offer(source=source, title=title, url=url, company=company if isinstance(company, str) else "")
    o.location = _loc_text(_pick(d, ("displayWorkplace", "location", "city", "workplace", "place", "locations")))
    _set_salary(o, _pick(d, ("salaryDisplayText", "salaryText", "salary")))
    o.published_at = iso(_pick(d, ("lastPublicated", "publishedAt", "publicationDate", "publishDate", "createdAt",
                                   "posted")))
    return o


def offers_from_json(data, source: str, url_builder: Callable[[dict, str], Optional[str]],
                     require_company: bool = True) -> list[Offer]:
    """Heuristic: a dictionary with title + company + link/slug = offer."""
    out: dict[str, Offer] = {}
    for d in walk(data):
        title = _json_title(d)
        if title is None:
            continue
        company = _json_company(d)
        if not is_company_ok(company, require_company):
            continue
        url = _json_url(d, url_builder)
        if not url:
            continue
        out.setdefault(url.split("?")[0], _json_offer(d, source, title, company, url))
    return list(out.values())


def _loc_from_dict(loc: dict) -> str:
    return clean(_pick(loc, ("name", "city", "displayName", "location")) or "")


def _loc_from_list(loc: list) -> str:
    parts = [_loc_text(x) for x in loc[:3]]
    return ", ".join(p for p in parts if p)


#: (JSON type, how to read a location from it) – a location is text, an object or a list of them
_LOC_READERS = ((str, str), (dict, _loc_from_dict), (list, _loc_from_list))


def _loc_text(loc) -> str:
    for kind, read in _LOC_READERS:
        if isinstance(loc, kind):
            return read(loc)
    return ""
