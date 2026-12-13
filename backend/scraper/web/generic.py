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


def soup_links(html: str, base: str) -> list[dict]:
    """Equivalent of the JS link collection, but for static HTML."""
    soup = BeautifulSoup(html, "html.parser")
    out, seen = [], set()
    for a in soup.find_all("a", href=True):
        href = urljoin(base, a["href"])
        if href in seen:
            continue
        seen.add(href)
        h = a.find(["h1", "h2", "h3", "h4"])
        card = a
        for _ in range(4):
            p = card.parent
            if len(card.get_text(" ", strip=True)) > 60 or p is None or p.name in ("body", "html", "[document]"):
                break
            hrefs = {x.get("href") for x in p.find_all("a", href=True)}
            if len(p.find_all(["h1", "h2", "h3", "h4"])) > 1 or len(hrefs) > 3:
                break
            card = p
        out.append({"href": href, "text": a.get_text("\n", strip=True)[:400],
                    "heading": h.get_text(" ", strip=True) if h else "",
                    "card": card.get_text("\n", strip=True)[:600]})
    return out


def offers_from_links(links: list[dict], source: str, pattern: str) -> list[Offer]:
    rx = re.compile(pattern, re.I)
    found: dict[str, Offer] = {}
    for l in links:
        href = l.get("href") or ""
        if not rx.search(href):
            continue
        title = clean(l.get("heading")) or _first_line(l.get("text"))
        if not title or len(title) < 4 or len(title) > 160:
            continue
        lines = [clean(x) for x in (l.get("card") or l.get("text") or "").split("\n")]
        lines = [x for x in lines if x and x != title and not _NOISE.match(x)]
        salary = next((x for x in lines if _SALARY_RE.search(x)), "")
        company, location, tags = classify_lines([x for x in lines if x != salary and len(x) < 80])
        o = Offer(source=source, title=title, url=href, company=company, location=location, tags=tags)
        if salary:
            o.salary_text = salary
            o.salary_min, o.salary_max, o.salary_currency, o.salary_period = parse_salary_text(salary)
        key = href.split("?")[0]
        if key not in found:
            found[key] = o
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


def offers_from_json(data, source: str, url_builder: Callable[[dict, str], Optional[str]],
                     require_company: bool = True) -> list[Offer]:
    """Heuristic: a dictionary with title + company + link/slug = offer."""
    out: dict[str, Offer] = {}
    for d in walk(data):
        title = _pick(d, _TITLE_KEYS)
        if not isinstance(title, str) or not (3 < len(title) < 160):
            continue
        company = _pick(d, _COMPANY_KEYS)
        if isinstance(company, dict):
            company = _pick(company, ("name", "displayName", "companyName"))
        if require_company and not isinstance(company, str):
            continue
        raw_url = _pick(d, _URL_KEYS)
        url = url_builder(d, raw_url if isinstance(raw_url, str) else "")
        if not url:
            continue
        o = Offer(source=source, title=title, url=url, company=company if isinstance(company, str) else "")
        loc = _pick(d, ("displayWorkplace", "location", "city", "workplace", "place", "locations"))
        o.location = _loc_text(loc)
        sal = _pick(d, ("salaryDisplayText", "salaryText", "salary"))
        if isinstance(sal, str):
            o.salary_text = sal
            o.salary_min, o.salary_max, o.salary_currency, o.salary_period = parse_salary_text(sal)
        elif isinstance(sal, dict):
            o.salary_min, o.salary_max = to_float(sal.get("from") or sal.get("min")), to_float(sal.get("to") or sal.get("max"))
            o.salary_currency = (sal.get("currency") or "PLN").upper() if isinstance(sal.get("currency"), str) else "PLN"
        o.published_at = iso(_pick(d, ("lastPublicated", "publishedAt", "publicationDate", "publishDate", "createdAt", "posted")))
        out.setdefault(url.split("?")[0], o)
    return list(out.values())


def _loc_text(loc) -> str:
    if isinstance(loc, str):
        return loc
    if isinstance(loc, dict):
        return clean(_pick(loc, ("name", "city", "displayName", "location")) or "")
    if isinstance(loc, list):
        parts = [_loc_text(x) for x in loc[:3]]
        return ", ".join(p for p in parts if p)
    return ""
