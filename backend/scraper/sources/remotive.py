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
        last = db.get_meta("remotive_last_fetch")
        min_h = float(self.cfg.get("min_hours_between_runs", 6))
        if last:
            hours = (datetime.now(timezone.utc) - datetime.fromisoformat(last)).total_seconds() / 3600
            if hours < min_h:
                self.log(f"skipping – last fetched {hours:.1f} h ago (API limit: a few times a day)")
                return []
        data = self.ctx.http.get(API, headers={"Accept": "application/json"}, timeout=60).json()
        db.set_meta("remotive_last_fetch", datetime.now(timezone.utc).isoformat())
        allowed = [a.lower() for a in self.cfg.get("allowed_locations", DEFAULT_ALLOWED)]
        out = []
        for j in data.get("jobs") or []:
            where = (j.get("candidate_required_location") or "").lower()
            if where and not any(a in where for a in allowed):
                continue
            kws = match_keywords(f"{j.get('title','')} {' '.join(j.get('tags') or [])}", self.keywords)
            if not kws:
                continue
            o = Offer(source="remotive", title=j.get("title") or "", url=j.get("url") or "",
                      company=j.get("company_name") or "", remote=True,
                      location=f"Zdalnie ({j.get('candidate_required_location') or 'Worldwide'})",
                      published_at=iso(j.get("publication_date")), keywords=kws,
                      tags=[*(j.get("tags") or [])[:10], j.get("category") or ""])
            if j.get("salary"):
                o.salary_text = str(j["salary"])
                o.salary_min, o.salary_max, o.salary_currency, o.salary_period = parse_salary_text(o.salary_text)
                if o.salary_min and o.salary_min > 20000 and o.salary_period == "month":
                    o.salary_period = "year"   # Remotive usually gives yearly amounts in USD
            if o.url and o.title:
                out.append(o.finalize())
        self.log(f"{len(out)} matching offers of {len(data.get('jobs') or [])}")
        return out
