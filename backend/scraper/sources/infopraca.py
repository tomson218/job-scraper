"""infopraca.pl – a general job board (many offers from labour offices and agencies); plain server HTML.

Search: https://www.infopraca.pl/praca?q=<phrase>&page=<n> (robots.txt blocks only account pages). Every result is an
`article.job-card`: title link, company, meta items (location, working time, salary) and a short description, which
often names the contract and remote work. The search also matches descriptions, so the board has
`strict_title_match` on (config.default.json): only titles with a phrase are kept.
"""
from __future__ import annotations

import re

from bs4 import BeautifulSoup

from scraper.parsing import employment
from scraper.parsing.detect import CONTRACT_ORDER, detect_contracts, detect_remote, detect_work_mode
from scraper.parsing.models import Offer
from scraper.parsing.salary import parse_salary_text
from .base import Source, absolute, has_href

BASE = "https://www.infopraca.pl"
SEARCH = f"{BASE}/praca"
_SALARY = re.compile(r"\d.*(pln|zł|eur)", re.I)


def _text(el) -> str:
    return el.get_text(" ", strip=True) if el is not None else ""


def is_salary(text: str) -> bool:
    return bool(_SALARY.search(text))


def _location(meta: list[str]) -> str:
    """'Koprki, k., Warszawa, mazowieckie' – the first meta item that is neither a salary nor a working time."""
    place = next((m for m in meta if not is_salary(m) and not employment.detect(m)), "")
    return place[:120]


def _salary(meta: list[str]) -> str:
    return next((m for m in meta if is_salary(m)), "")


def parse_card(card) -> Offer | None:
    link = card.select_one("a.job-card__title-link")
    if not has_href(link):
        return None
    meta = [_text(m) for m in card.select(".job-card__meta-item")]
    salary = _salary(meta)
    description = _text(card.select_one(".job-card__description"))
    title = _text(link)
    remote = detect_remote(f"{title} {description}")
    o = Offer(source="infopraca", title=title, url=absolute(link["href"], BASE),
              company=_text(card.select_one(".job-card__company")), location=_location(meta), remote=remote,
              salary_text=salary, work_mode=detect_work_mode(remote, description))
    o.salary_min, o.salary_max, o.salary_currency, o.salary_period = parse_salary_text(salary)
    o.contracts = sorted(set(detect_contracts(description)), key=CONTRACT_ORDER.index)
    o.employment = employment.detect(" | ".join([*meta, description]))
    return o


def parse_html(html: str) -> list[Offer]:
    soup = BeautifulSoup(html, "html.parser")
    offers = (parse_card(card) for card in soup.select("article.job-card"))
    return list({o.url: o for o in offers if o is not None}.values())


class InfoPraca(Source):
    key = "infopraca"
    name = "infopraca.pl"

    def search(self, term: str) -> list[Offer]:
        out: dict[str, Offer] = {}
        for page in range(1, self.max_pages + 1):
            params = {"q": term, **({"page": page} if page > 1 else {})}
            got = parse_html(self.ctx.http.get(SEARCH, params=params).text)
            new = {o.url: o for o in got if o.url not in out}
            out.update(new)
            if not new:
                break
        return list(out.values())
