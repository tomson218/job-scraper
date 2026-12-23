"""Jooble – a job search engine that gathers offers from many boards; official REST API.

API: POST https://<country>.jooble.org/api/<key> with JSON {"keywords", "location", "page"}; the answer is
{"totalCount", "jobs": [{"title", "location", "snippet", "salary", "source", "type", "link", "company", "updated",
"id"}]}. The key is free but personal (https://jooble.org/api/about, one key per country): it is read from the
JOOBLE_API_KEY environment variable or from sources.jooble.api_key in the settings – without it the board is skipped.
The free plan allows about 100 requests a day (HTTP 429 above that), so a phrase asks for at most `max_pages` pages.
The site's HTML is behind bot protection, which is why only the API is used.
"""
from __future__ import annotations

import os

from bs4 import BeautifulSoup

from scraper.parsing import employment
from scraper.parsing.detect import CONTRACT_ORDER, detect_contracts, detect_remote, detect_work_mode
from scraper.parsing.models import Offer
from scraper.parsing.salary import parse_salary_text
from scraper.parsing.textutil import iso
from scraper.web.net import Blocked
from .base import Source

DEFAULT_API = "https://pl.jooble.org/api/"
ENV_KEY = "JOOBLE_API_KEY"
#: the API returns 20 jobs a page; fewer = the last page
FULL_PAGE = 20


def api_key(cfg: dict) -> str:
    return (os.environ.get(ENV_KEY) or cfg.get("api_key") or "").strip()


def has_api_key(cfg: dict) -> bool:
    return bool(api_key(cfg))


def is_full_page(jobs: list) -> bool:
    return len(jobs) >= FULL_PAGE


def _plain(html: str) -> str:
    """'<b>Analityk</b>&nbsp;danych...' -> 'Analityk danych...'"""
    return BeautifulSoup(html or "", "html.parser").get_text(" ", strip=True)


def _text(job: dict, key: str) -> str:
    return job.get(key) or ""


def parse_job(job: dict) -> Offer | None:
    title, link = _plain(_text(job, "title")), _text(job, "link")
    if not title or not link:
        return None
    snippet = _plain(_text(job, "snippet"))
    location = _text(job, "location")
    salary = _text(job, "salary")
    kind = _text(job, "type")
    remote = detect_remote(f"{title} {location} {kind} {snippet}")
    o = Offer(source="jooble", title=title, url=link, company=_text(job, "company"), location=location[:120],
              remote=remote, salary_text=salary, published_at=iso(job.get("updated")),
              work_mode=detect_work_mode(remote, f"{title} {snippet}"))
    o.salary_min, o.salary_max, o.salary_currency, o.salary_period = parse_salary_text(salary)
    o.contracts = sorted(set(detect_contracts(f"{kind} | {snippet}")), key=CONTRACT_ORDER.index)
    o.employment = employment.detect(f"{kind} | {snippet}")
    return o


def _new_offers(found: list[Offer], out: dict[str, Offer]) -> dict[str, Offer]:
    return {o.url: o for o in found if o.url not in out}


def parse_jobs(data: dict) -> list[Offer]:
    offers = (parse_job(j) for j in data.get("jobs") or [])
    return list({o.url: o for o in offers if o is not None}.values())


class Jooble(Source):
    key = "jooble"
    name = "Jooble"

    def fetch(self) -> list[Offer]:
        if not has_api_key(self.cfg):
            self.log(f"skipped – no API key (set {ENV_KEY} or sources.jooble.api_key; free at jooble.org/api/about)")
            return []
        return super().fetch()

    def search(self, term: str) -> list[Offer]:
        url = self._api_url()
        location = self._location()
        out: dict[str, Offer] = {}
        for page in range(1, self.max_pages + 1):
            data = self._post(url, {"keywords": term, "location": location, "page": page})
            out.update(_new_offers(parse_jobs(data), out))
            if not is_full_page(data.get("jobs") or []):
                break
        return list(out.values())

    def _api_url(self) -> str:
        return (self.cfg.get("api_url") or DEFAULT_API).rstrip("/") + "/" + api_key(self.cfg)

    def _location(self) -> str:
        return self.cfg.get("location") or self.ctx.cfg.get("location") or ""

    def _post(self, url: str, body: dict) -> dict:
        """The key is part of the URL – keep it out of error messages that reach the log."""
        try:
            return self.ctx.http.post_json(url, body).json()
        except Blocked as e:
            raise Blocked(str(e).replace(api_key(self.cfg), "***")) from None
