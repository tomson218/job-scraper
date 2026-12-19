"""GoWork.pl – a general job board (known for company reviews); the result list is server-rendered HTML.

Search: https://www.gowork.pl/praca/<ascii slug>;st, next pages .../praca/<slug>;st/<n>;pg (robots.txt blocks only
account, apply and click-out pages). An offer links to /oferta/<title slug>,<id>,<city slug>; its card holds, in
order: the title, the company (a link to /opinie_czytaj,<id>), the place ("Warszawa + 8 lokalizacji") and labels
(contract, working time, work mode, level, salary, "Opublikowano: dd.mm.yyyy"). The page is a Nuxt app whose class
names change, so cards are found from the offer links, not from CSS classes. The search also matches related
positions, so the board has `strict_title_match` on (config.default.json): only titles with a phrase are kept.
GoWork sits behind Cloudflare: when the plain request is refused, the board switches to the browser (as pracuj.pl).
"""
from __future__ import annotations

import re
from datetime import datetime

from bs4 import BeautifulSoup, Tag

from scraper.parsing import employment
from scraper.parsing.detect import CONTRACT_ORDER, detect_contracts, normalize_level
from scraper.parsing.models import Offer
from scraper.parsing.salary import parse_salary_text
from scraper.web.net import Blocked
from .base import Source
from .pracapl import slug

BASE = "https://www.gowork.pl"
OFFER_RX = re.compile(r"/oferta/[^/?#,]+,[A-Za-z0-9]{8,},[^/?#]*")
_SALARY = re.compile(r"\d.*(zł|pln|€|eur)", re.I)
_PUBLISHED = re.compile(r"opublikowano:?\s*(\d{1,2})\.(\d{1,2})\.(\d{4})", re.I)
_LEVEL = re.compile(r"\((junior|mid / regular|senior)\)", re.I)
#: work mode labels exactly as the board shows them ("rekrutacja zdalna" is remote recruitment, not remote work)
WORK_MODES = {"zdalna": "remote", "praca zdalna": "remote", "hybrydowa": "hybrid", "praca hybrydowa": "hybrid",
              "stacjonarna": "office", "praca stacjonarna": "office", "mobilna": ""}
#: card texts that are neither the place nor a label we read
NOISE = ("dodaj do aplikowania", "podsumowanie ai", "rekrutacja zdalna", "loading", "oferta przyjazna",
         "наймемо", "nowa", "polecana", "pilne")


def search_url(term: str, page: int = 1) -> str:
    suffix = f"/{page};pg" if page > 1 else ""
    return f"{BASE}/praca/{slug(term)};st{suffix}"


def _absolute(href: str) -> str:
    return href if href.startswith("http") else BASE + href


def is_offer_link(href: str) -> bool:
    return bool(OFFER_RX.search(href or ""))


def is_salary(text: str) -> bool:
    return bool(_SALARY.search(text))


def is_published(text: str) -> bool:
    return bool(_PUBLISHED.search(text))


def is_work_mode(text: str) -> bool:
    return text.lower() in WORK_MODES


def is_level(text: str) -> bool:
    return bool(_LEVEL.search(text)) or text.lower() in ("ekspert", "menadżer", "menedżer", "kierownik / koordynator")


def is_noise(text: str) -> bool:
    return text.lower().startswith(NOISE)


def has_contract(text: str) -> bool:
    return bool(detect_contracts(text))


def has_working_time(text: str) -> bool:
    return bool(employment.detect(text))


def names_contract(text: str) -> bool:
    return "umowa" in text.lower()


#: what makes a card text a label rather than the place
_LABEL_CHECKS = (is_salary, is_published, is_work_mode, is_level, is_noise, has_contract, has_working_time,
                 names_contract)


def is_label(text: str) -> bool:
    return any(check(text) for check in _LABEL_CHECKS)


def _offer_urls(el: Tag) -> set[str]:
    return {OFFER_RX.search(a["href"]).group(0) for a in el.find_all("a", href=True) if is_offer_link(a["href"])}


def is_inside_page(el: Tag) -> bool:
    """Below <body>: climbing higher would only reach the page itself."""
    return el.parent is not None and el.parent.name not in ("body", "html", "[document]")


def holds_only(el: Tag, url: str) -> bool:
    return _offer_urls(el) <= {url}


def _card(link: Tag, url: str) -> Tag:
    """The largest ancestor of an offer link that holds no other offer."""
    card = link
    while is_inside_page(card) and holds_only(card.parent, url):
        card = card.parent
    return card


def _published(texts: list[str]) -> str:
    m = next((_PUBLISHED.search(t) for t in texts if is_published(t)), None)
    return datetime(int(m.group(3)), int(m.group(2)), int(m.group(1))).date().isoformat() if m else ""


def _place(texts: list[str]) -> str:
    """'Warszawa + 8 lokalizacji' -> 'Warszawa'; the first card text that is not a label."""
    place = next((t for t in texts if not is_label(t)), "")
    return place.split(" + ")[0][:120]


def _title(card: Tag) -> str:
    """The longest text of a link to the offer in the card."""
    return max((a.get_text(" ", strip=True) for a in card.find_all("a", href=True) if is_offer_link(a["href"])),
               key=len, default="")


def _company(card: Tag) -> str:
    company_link = card.select_one('a[href*="opinie_czytaj"]')
    return company_link.get_text(" ", strip=True) if company_link is not None else ""


def _texts(card: Tag, title: str, company: str) -> list[str]:
    return [t for t in card.stripped_strings if t not in (title, company)]


def _labels(texts: list[str]) -> str:
    return " | ".join(t for t in texts if is_label(t))


def _salary(texts: list[str]) -> str:
    return next((t for t in texts if is_salary(t)), "")


def _mode(texts: list[str]) -> str:
    return next((WORK_MODES[t.lower()] for t in texts if is_work_mode(t)), "")


def _level(texts: list[str]) -> str:
    return normalize_level(" ".join(t for t in texts if _LEVEL.search(t)))


def parse_card(link: Tag) -> Offer | None:
    path = OFFER_RX.search(link["href"]).group(0)
    card = _card(link, path)
    title = _title(card)
    if not title:
        return None
    company = _company(card)
    texts = _texts(card, title, company)
    labels = _labels(texts)
    salary = _salary(texts)
    mode = _mode(texts)
    o = Offer(source="gowork", title=title, url=_absolute(path), company=company, location=_place(texts),
              remote=mode == "remote", work_mode=mode, salary_text=salary, published_at=_published(texts),
              level=_level(texts))
    o.salary_min, o.salary_max, o.salary_currency, o.salary_period = parse_salary_text(salary)
    o.contracts = sorted(set(detect_contracts(labels)), key=CONTRACT_ORDER.index)
    o.employment = employment.detect(labels)
    return o


def parse_html(html: str) -> list[Offer]:
    soup = BeautifulSoup(html, "html.parser")
    offers = (parse_card(a) for a in soup.find_all("a", href=True) if is_offer_link(a["href"]))
    return list({o.url: o for o in offers if o is not None}.values())


class GoWork(Source):
    key = "gowork"
    name = "GoWork.pl"

    def search(self, term: str) -> list[Offer]:
        out: dict[str, Offer] = {}
        for page in range(1, self.max_pages + 1):
            got = self._page(search_url(term, page))
            new = {o.url: o for o in got if o.url not in out}
            out.update(new)
            if not new:
                break
        return list(out.values())

    def _page(self, url: str) -> list[Offer]:
        try:
            return parse_html(self.ctx.http.get(url).text)
        except Blocked as e:
            self.log(f"{e} – opening the page in the browser")
        res = self.ctx.browser.render(url, scrolls=2)
        if res["blocked"]:
            raise Blocked("GoWork.pl showed a verification screen – set \"headless\": false in Settings")
        return parse_html(res["html"])
