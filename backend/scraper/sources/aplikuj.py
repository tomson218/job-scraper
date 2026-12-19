"""aplikuj.pl – a general job board (many agency and retail offers); plain server HTML.

robots.txt blocks the search (/szukaj/, ?q=, ?keyword=) and every listing parameter including ?page=, but allows the
keyword pages it lists in its own sitemap (sitemap/search_keywords_*.xml): https://www.aplikuj.pl/praca/<ascii slug>.
So one phrase = one keyword page = the newest ~50 offers, with no further pages. Every result is an `li.offer-card`:
title link, company and labels (work place, contract, work mode, salary). The keyword page also lists related offers,
so the board has `strict_title_match` on (config.default.json): only titles with a phrase are kept.
"""
from __future__ import annotations

from bs4 import BeautifulSoup

from scraper.parsing import employment
from scraper.parsing.detect import CONTRACT_ORDER, detect_contracts, work_mode_from
from scraper.parsing.models import Offer
from scraper.parsing.salary import parse_salary_text
from .base import Source, absolute, has_href
from .pracapl import slug

BASE = "https://www.aplikuj.pl"
REMOTE_LABELS = {"remoteWork"}


def keyword_url(term: str) -> str:
    return f"{BASE}/praca/{slug(term)}"


def _text(el) -> str:
    return el.get_text(" ", strip=True) if el is not None else ""


def _labels(card) -> dict[str, list[str]]:
    """{'workPlace': ['Warszawa'], 'employmentType': ['umowa o pracę'], 'hybridWork': [...], ...}"""
    out: dict[str, list[str]] = {}
    for li in card.select("li.offer-card-labels-list-item"):
        kind = next((c.split("--", 1)[1] for c in li.get("class", []) if "--" in c), "")
        out.setdefault(kind, []).append(_text(li))
    return out


def is_remote(labels: dict[str, list[str]]) -> bool:
    return bool(REMOTE_LABELS & labels.keys()) or any("zdaln" in p.lower() for p in labels.get("workPlace", []))


def _places(labels: dict[str, list[str]]) -> list[str]:
    return [p for p in labels.get("workPlace", []) if "zdaln" not in p.lower()]


def _salary(labels: dict[str, list[str]]) -> str:
    return (labels.get("salary") or [""])[0]


def _title(link) -> str:
    return link.get("title") or _text(link)


def parse_card(card) -> Offer | None:
    link = card.select_one("a.offer-title")
    if not has_href(link):
        return None
    labels = _labels(card)
    remote = is_remote(labels)
    contract_text = " | ".join(labels.get("employmentType", []))
    salary = _salary(labels)
    company = card.select_one('a[href*="/pracodawca/"]')
    o = Offer(source="aplikuj", title=_title(link), url=absolute(link["href"], BASE), company=_text(company),
              location=", ".join(_places(labels))[:120], remote=remote, salary_text=salary,
              work_mode=work_mode_from(" ".join(labels).lower(), remote))
    o.salary_min, o.salary_max, o.salary_currency, o.salary_period = parse_salary_text(salary)
    o.contracts = sorted(set(detect_contracts(contract_text)), key=CONTRACT_ORDER.index)
    o.employment = employment.detect(f"{o.title} | {contract_text}")
    return o


def parse_html(html: str) -> list[Offer]:
    soup = BeautifulSoup(html, "html.parser")
    offers = (parse_card(card) for card in soup.select("li.offer-card"))
    return list({o.url: o for o in offers if o is not None}.values())


class Aplikuj(Source):
    key = "aplikuj"
    name = "aplikuj.pl"

    def search(self, term: str) -> list[Offer]:
        return parse_html(self.ctx.http.get(keyword_url(term)).text)
