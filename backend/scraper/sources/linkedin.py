"""LinkedIn – public offer list for logged-out users (jobs-guest).
No login and no account of yours. LinkedIn quickly limits the number of requests (HTTP 429),
so on a block we stop and try again on the next refresh."""
from bs4 import BeautifulSoup

from scraper.parsing.models import Offer
from scraper.parsing.salary import parse_salary_text
from scraper.parsing.textutil import iso
from scraper.web.net import Blocked
from .base import Source, FatalSourceError

API = "https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search"
LOCATIONS = {"polska": "Poland", "poland": "Poland"}


class LinkedIn(Source):
    key = "linkedin"
    name = "LinkedIn"

    def search(self, term: str) -> list[Offer]:
        loc = self.ctx.cfg.get("location") or "Polska"
        loc = LOCATIONS.get(loc.lower(), loc)
        out: dict[str, Offer] = {}
        start = 0
        for _ in range(self.max_pages * 2):   # LinkedIn returns ~10 offers per request
            params = {"keywords": term, "location": loc, "start": start, "f_TPR": "r1209600"}  # last 14 days
            try:
                html = self.ctx.http.get(API, params=params).text
            except Blocked as e:
                raise FatalSourceError(f"LinkedIn is rate-limiting ({e}) – try later") from e
            got = self.parse(html)
            if not got:
                break
            for o in got:
                out.setdefault(o.url, o)
            start += len(got)
        return list(out.values())

    @staticmethod
    def parse(html: str) -> list[Offer]:
        soup = BeautifulSoup(html, "html.parser")
        offers = (_card_offer(card) for card in soup.select("div.base-card, li > div[data-entity-urn]"))
        return [o for o in offers if o]


def _text(el) -> str:
    return el.get_text(" ", strip=True) if el else ""


def _link(card):
    return card.select_one("a.base-card__full-link") or card.find("a", href=True)


def _set_salary(o: Offer, card) -> None:
    sal = card.select_one(".job-search-card__salary-info")
    if sal:
        o.salary_text = sal.get_text(" ", strip=True)
        o.salary_min, o.salary_max, o.salary_currency, o.salary_period = parse_salary_text(o.salary_text)


def has_datetime(when) -> bool:
    return bool(when) and bool(when.get("datetime"))


def _set_published(o: Offer, card) -> None:
    when = card.find("time")
    if has_datetime(when):
        o.published_at = iso(when["datetime"])


def _card_offer(card) -> Offer | None:
    a = _link(card)
    title = card.select_one(".base-search-card__title, h3")
    if not a or not title:
        return None
    o = Offer(source="linkedin", title=title.get_text(" ", strip=True), url=a["href"],
              company=_text(card.select_one(".base-search-card__subtitle, h4")),
              location=_text(card.select_one(".job-search-card__location")))
    _set_salary(o, card)
    _set_published(o, card)
    return o.finalize()
