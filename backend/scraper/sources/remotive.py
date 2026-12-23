"""Remotive – official public API (remote offers from all over the world).
API terms: at most a few requests per day, so we fetch the whole list in ONE
request and filter locally; the next fetch only after min_hours_between_runs."""
from datetime import datetime, timezone

from scraper.storage import db
from scraper.parsing.models import Offer
from scraper.parsing.detect import match_keywords
from scraper.parsing.salary import parse_salary_text
from scraper.parsing.textutil import iso
from .base import Source

API = "https://remotive.com/api/remote-jobs"
DEFAULT_ALLOWED = ["worldwide", "anywhere", "europe", "emea", "eu", "poland", "cet", "cest", "global"]


class Remotive(Source):
    key = "remotive"
    name = "Remotive"
    local_filter = True

    def fetch(self) -> list[Offer]:
        if self._is_too_soon():
            return []
        data = self.ctx.http.get(API, headers={"Accept": "application/json"}, timeout=60).json()
        db.set_meta("remotive_last_fetch", datetime.now(timezone.utc).isoformat())
        jobs = data.get("jobs") or []
        out = self._offers(jobs, _allowed(self.cfg))
        self.log(f"{len(out)} matching offers of {len(jobs)}")
        return out

    def _is_too_soon(self) -> bool:
        """The API allows only a few requests a day – the last fetch was less than min_hours_between_runs ago."""
        last = db.get_meta("remotive_last_fetch")
        min_h = float(self.cfg.get("min_hours_between_runs", 6))
        if not last:
            return False
        hours = _hours_since(last)
        if hours < min_h:
            self.log(f"skipping – last fetched {hours:.1f} h ago (API limit: a few times a day)")
            return True
        return False

    def _offers(self, jobs: list[dict], allowed: list[str]) -> list[Offer]:
        out = []
        for j in jobs:
            if not is_allowed_place(j, allowed):
                continue
            kws = _job_keywords(j, self.keywords)
            if not kws:
                continue
            o = _job_offer(j, kws)
            _set_salary(o, j)
            if is_complete(o):
                out.append(o.finalize())
        return out


YEARLY_FROM = 20000   # a "monthly" amount above this is a yearly one


def _hours_since(iso_time: str) -> float:
    return (datetime.now(timezone.utc) - datetime.fromisoformat(iso_time)).total_seconds() / 3600


def _allowed(cfg: dict) -> list[str]:
    return [a.lower() for a in cfg.get("allowed_locations", DEFAULT_ALLOWED)]


def is_allowed_place(j: dict, allowed: list[str]) -> bool:
    """No location required, or one of the allowed ones (worldwide, Europe, Poland…)."""
    where = (j.get("candidate_required_location") or "").lower()
    return not where or any(a in where for a in allowed)


def _job_text(j: dict, key: str) -> str:
    return j.get(key) or ""


def _job_tags(j: dict) -> list[str]:
    return j.get("tags") or []


def _job_keywords(j: dict, keywords: list) -> list[str]:
    return match_keywords(f"{j.get('title', '')} {' '.join(_job_tags(j))}", keywords)


def _job_location(j: dict) -> str:
    return f"Zdalnie ({j.get('candidate_required_location') or 'Worldwide'})"


def _job_offer(j: dict, kws: list[str]) -> Offer:
    return Offer(source="remotive", title=_job_text(j, "title"), url=_job_text(j, "url"),
                 company=_job_text(j, "company_name"), remote=True, location=_job_location(j),
                 published_at=iso(j.get("publication_date")), keywords=kws,
                 tags=[*_job_tags(j)[:10], _job_text(j, "category")])


def is_yearly_amount(o: Offer) -> bool:
    return bool(o.salary_min) and o.salary_min > YEARLY_FROM and o.salary_period == "month"


def _set_salary(o: Offer, j: dict) -> None:
    if not j.get("salary"):
        return
    o.salary_text = str(j["salary"])
    o.salary_min, o.salary_max, o.salary_currency, o.salary_period = parse_salary_text(o.salary_text)
    if is_yearly_amount(o):
        o.salary_period = "year"   # Remotive usually gives yearly amounts in USD


def is_complete(o: Offer) -> bool:
    return bool(o.url) and bool(o.title)
