"""praca.pl – a large general job board (strong outside IT); the search result page is plain server HTML.

Search: https://www.praca.pl/s-<ascii slug>.html?p=<phrase>, next pages s-<slug>_<n>.html?p=<phrase>
(robots.txt allows the search and the offer pages). Every result is an `li.listing-v2__item` with the title,
company, location and tags: salary, work mode, contract, level and working time. The search also matches the
offer text, so the board has `strict_title_match` on (config.default.json): only titles with a phrase are kept.
"""
from __future__ import annotations

import re
from urllib.parse import quote

from bs4 import BeautifulSoup

from scraper.parsing import employment, geo
from scraper.parsing.detect import CONTRACT_ORDER, detect_contracts, normalize_level, work_mode_from
from scraper.parsing.models import Offer
from scraper.parsing.salary import parse_salary_text
from .base import Source, absolute, has_href

BASE = "https://www.praca.pl"
#: a full page has about 50 results; fewer = the last page
FULL_PAGE = 40


def slug(term: str) -> str:
    """'Analityk danych' -> 'analityk-danych' (Polish letters in the path give a 404)."""
    return re.sub(r"[^a-z0-9]+", "-", geo.norm(term)).strip("-")


def search_url(term: str, page: int = 1) -> str:
    suffix = f"_{page}" if page > 1 else ""
    return f"{BASE}/s-{slug(term)}{suffix}.html?p={quote(term)}"


def _text(el) -> str:
    return el.get_text(" ", strip=True) if el is not None else ""


def _level(tags: list[str]) -> str:
    """'Młodszy specjalista (junior) / specjalista (mid)' -> the lowest level named."""
    text = " ".join(tags).lower()
    for level in ("junior", "mid", "senior"):
        if f"({level})" in text:
            return level
    return normalize_level(text)


def _location(li) -> str:
    regions = [_text(a) for a in li.select(".listing-v2__region-text")]
    if regions:
        return ", ".join(dict.fromkeys(r for r in regions if r))[:120]
    return _text(li.select_one(".listing-v2__location"))


def _modes(li) -> str:
    return " ".join(_text(t) for t in li.select(".listing-v2__tag--mode")).lower()


def _title(link) -> str:
    return link.get("title") or _text(link)


def _company(li) -> str:
    return _text(li.select_one(".listing-v2__employer")) or _text(li.select_one(".listing-v2__company"))


def parse_item(li) -> Offer | None:
    link = li.select_one("a.listing-v2__title")
    if not has_href(link):
        return None
    url = link["href"].split("#")[0]
    tags = [_text(t) for t in li.select(".listing-v2__tag:not(.listing-v2__tag--salary)")]
    salary = _text(li.select_one(".listing-v2__tag--salary"))
    modes = _modes(li)
    remote = "zdaln" in modes
    o = Offer(source="pracapl", title=_title(link), url=absolute(url, BASE), company=_company(li),
              location=_location(li), remote=remote, salary_text=salary, level=_level(tags),
              work_mode=work_mode_from(modes, remote))
    o.salary_min, o.salary_max, o.salary_currency, o.salary_period = parse_salary_text(salary)
    tag_text = " | ".join(tags)
    o.contracts = sorted(set(detect_contracts(tag_text)), key=CONTRACT_ORDER.index)
    o.employment = employment.detect(tag_text)
    return o


def parse_html(html: str) -> list[Offer]:
    soup = BeautifulSoup(html, "html.parser")
    offers = (parse_item(li) for li in soup.select("li.listing-v2__item"))
    return list({o.url: o for o in offers if o is not None}.values())


class PracaPl(Source):
    key = "pracapl"
    name = "praca.pl"

    def search(self, term: str) -> list[Offer]:
        out: dict[str, Offer] = {}
        for page in range(1, self.max_pages + 1):
            got = parse_html(self.ctx.http.get(search_url(term, page)).text)
            new = {o.url: o for o in got if o.url not in out}
            out.update(new)
            if len(got) < FULL_PAGE or not new:
                break
        return list(out.values())
