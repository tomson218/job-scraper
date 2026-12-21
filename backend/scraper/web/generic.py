"""Generic offer extraction from the links on a page (JSON: generic_json.py).
Used as a fallback when a board changes its layout or has no API."""
from __future__ import annotations

import re
from typing import Optional
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from scraper.parsing.models import Offer
from scraper.parsing.salary import parse_salary_text
from scraper.parsing.textutil import clean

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
