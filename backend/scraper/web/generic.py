"""Generic offer extraction: from links on a page and from any JSON.
Used as a fallback when a board changes its layout or has no API."""
from __future__ import annotations

import re
from typing import Callable, Iterator, Optional
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from scraper.parsing.models import Offer
from scraper.parsing.salary import parse_salary_text, to_float
from scraper.parsing.textutil import clean, iso

_SALARY_RE = re.compile(r"\d[\d\s.,]*\s*(zł|pln|eur|€|usd|\$|chf|gbp|£)", re.I)
_NOISE = re.compile(r"^(nowa|nowość|new|super ?oferta|zdalnie|hybrydowo|stacjonarnie|remote|hybrid|on-?site|"
                    r"aplikuj( szybko)?|apply|\d+\s*(dni|dzień|godz\w*|min\w*|h|d)\s*(temu)?|dzisiaj|wczoraj|today|"
                    r"wyróżnion\w*|promowan\w*|top|hot|\+\d+|b2b|uop|umowa o pracę|kontrakt b2b|\d+ lokalizacj\w*)$", re.I)


_HEADINGS = ["h1", "h2", "h3", "h4"]
_TOP_TAGS = ("body", "html", "[document]")


def is_card_complete(card, parent) -> bool:
    """The tile already has enough text, or there is nothing above it to grow into."""
    return len(card.get_text(" ", strip=True)) > 60 or parent is None or parent.name in _TOP_TAGS


def is_list_container(parent) -> bool:
    """The parent holds several offers (more than one heading or link) – it is the list, not one tile."""
    hrefs = {x.get("href") for x in parent.find_all("a", href=True)}
    return len(parent.find_all(_HEADINGS)) > 1 or len(hrefs) > 3


def _card_of(a):
    """The tile around a link: its ancestors, while they still hold only this one offer."""
    card = a
    for _ in range(4):
        parent = card.parent
        if is_card_complete(card, parent):
            break
        if is_list_container(parent):
            break
        card = parent
    return card


def _text_of(tag) -> str:
    return tag.get_text(" ", strip=True) if tag else ""


def _link_row(a, href: str) -> dict:
    return {"href": href, "text": a.get_text("\n", strip=True)[:400],
            "heading": _text_of(a.find(_HEADINGS)),
            "card": _card_of(a).get_text("\n", strip=True)[:600]}


def soup_links(html: str, base: str) -> list[dict]:
    """Equivalent of the JS link collection, but for static HTML."""
    soup = BeautifulSoup(html, "html.parser")
    out, seen = [], set()
    for a in soup.find_all("a", href=True):
        href = urljoin(base, a["href"])
        if href in seen:
            continue
        seen.add(href)
        out.append(_link_row(a, href))
    return out


def _link_title(link: dict) -> str:
    return clean(link.get("heading")) or _first_line(link.get("text"))


def is_title_ok(title: str) -> bool:
    return bool(title) and 4 <= len(title) <= 160


def _raw_lines(link: dict) -> list[str]:
    return [clean(x) for x in (link.get("card") or link.get("text") or "").split("\n")]


def is_info_line(line: str, title: str) -> bool:
    """A tile line that says something about the offer (not the title again, not a badge like "New")."""
    return bool(line) and line != title and not _NOISE.match(line)


def _card_lines(link: dict, title: str) -> list[str]:
    return [x for x in _raw_lines(link) if is_info_line(x, title)]


def _salary_line(lines: list[str]) -> str:
    return next((x for x in lines if _SALARY_RE.search(x)), "")


def is_detail_line(line: str, salary: str) -> bool:
    return line != salary and len(line) < 80


def _set_salary_text(o: Offer, salary: str) -> None:
    if salary:
        o.salary_text = salary
        o.salary_min, o.salary_max, o.salary_currency, o.salary_period = parse_salary_text(salary)


def _link_offer(link: dict, source: str, href: str, title: str) -> Offer:
    lines = _card_lines(link, title)
    salary = _salary_line(lines)
    company, location, tags = classify_lines([x for x in lines if is_detail_line(x, salary)])
    o = Offer(source=source, title=title, url=href, company=company, location=location, tags=tags)
    _set_salary_text(o, salary)
    return o


def offers_from_links(links: list[dict], source: str, pattern: str) -> list[Offer]:
    rx = re.compile(pattern, re.I)
    found: dict[str, Offer] = {}
    for link in links:
        href = link.get("href") or ""
        if not rx.search(href):
            continue
        title = _link_title(link)
        if not is_title_ok(title):
            continue
        found.setdefault(href.split("?")[0], _link_offer(link, source, href, title))
    return list(found.values())


def classify_lines(lines: list[str]) -> tuple[str, str, list[str]]:
    """Lines of an offer tile -> (company, location, technologies).

    Previously it was "first line = company, second = location", so on solid.jobs
    technologies (".NET", "Python") ended up in the location field. Now the location is the line
    recognised as a city/voivodeship/remote, and technologies go to tags."""
    from scraper.parsing import geo, models, skills
    company, locations, tags = "", [], []
    for x in lines:
        if skills.looks_like_tech(x):
            tags.append(x)
        elif geo.looks_like_location(x, models.EXTRA_CITIES):
            locations.append(x)
        elif not company and not re.fullmatch(r"[\d\s.,/+-]+", x):
            company = x
    return company, ", ".join(dict.fromkeys(locations))[:160], tags


def _first_line(text: Optional[str]) -> str:
    for line in (text or "").split("\n"):
        line = clean(line)
        if line and not _NOISE.match(line):
            return line
    return ""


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
