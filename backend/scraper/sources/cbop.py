"""CBOP – Centralna Baza Ofert Pracy (oferty.praca.gov.pl), the public job offer database of Polish labour offices.

Strong for local and non-IT jobs. Uses the same JSON API as the portal itself:
POST /portal-api/v3/oferta/wyszukiwanie?page=N&size=M with {"stanowiska": [phrase]} – the phrase is matched
against the job title. No login; the usual pauses between requests (Http) apply.
"""
from __future__ import annotations

import re
from datetime import datetime, timezone

from scraper.parsing.models import Offer
from scraper.parsing.salary import parse_salary_text
from .base import Source

API = "https://oferty.praca.gov.pl/portal-api/v3/oferta/wyszukiwanie"
OFFER_URL = "https://oferty.praca.gov.pl/portal/lista-ofert/szczegoly-oferty/{id}"
PAGE_SIZE = 50


def _date(v) -> str:
    """'26.11.2026' -> ISO 8601 (UTC midnight); anything else -> ''."""
    try:
        return datetime.strptime(str(v or "").strip(), "%d.%m.%Y").replace(tzinfo=timezone.utc) \
            .isoformat(timespec="seconds")
    except ValueError:
        return ""


def _one_line(text) -> str:
    return re.sub(r"\s+", " ", str(text or "")).strip()


#: below this amount a "monthly" salary without a stated period is really an hourly rate (e.g. "od 33,00 do 40,00 PLN")
MAX_HOURLY_AMOUNT = 500


def is_monthly(period: str) -> bool:
    return period in ("", "month")


def is_hourly_amount(amount: float | None) -> bool:
    return amount is not None and amount < MAX_HOURLY_AMOUNT


def _period(period: str, top: float | None) -> str:
    """CBOP often omits the period – small amounts are hourly rates."""
    return "hour" if is_monthly(period) and is_hourly_amount(top) else period


def has_id_and_title(j: dict) -> bool:
    return bool(j.get("id")) and bool(_one_line(j.get("stanowisko")))


def parse(j: dict) -> Offer | None:
    """One offer from the API -> Offer (None when it has no id or title)."""
    if not has_id_and_title(j):
        return None
    contract = _one_line(j.get("rodzajUmowy"))
    salary = _one_line(j.get("wynagrodzenie"))[:200]
    o = Offer(source="cbop", title=_one_line(j["stanowisko"])[:200], url=OFFER_URL.format(id=j["id"]),
              company=_one_line(j.get("pracodawca")), location=_one_line(j.get("miejscePracy")),
              published_at=_date(j.get("dataDodaniaCbop")), salary_text=salary,
              tags=[t for t in (contract, _one_line(j.get("typOferty"))) if t])
    o.salary_min, o.salary_max, o.salary_currency, period = parse_salary_text(salary)
    o.salary_period = _period(period, o.salary_max or o.salary_min)
    return o.finalize()


def _page(data: dict) -> tuple[list[dict], bool]:
    """(offers on the page, is it the last page)"""
    page = ((data or {}).get("payload") or {}).get("ofertyPracyPage") or {}
    return page.get("content") or [], page.get("last", True) is not False


def _parsed(items: list[dict]) -> list[Offer]:
    return [o for o in (parse(j) for j in items) if o]


class Cbop(Source):
    key = "cbop"
    name = "CBOP (praca.gov.pl)"

    def search(self, term: str) -> list[Offer]:
        out: list[Offer] = []
        for page in range(self.max_pages):
            data = self.ctx.http.post_json(API, {"stanowiska": [term]},
                                           params={"page": page, "size": PAGE_SIZE}, timeout=30).json()
            items, is_last = _page(data)
            out.extend(_parsed(items))
            if is_last or self.ctx.should_stop():
                break
        return out
