"""Shared offer model and helpers (level, remote work, salary, phrase matching)."""
from __future__ import annotations

import hashlib
from dataclasses import dataclass, field, asdict
from typing import Optional

from scraper.parsing import geo
from scraper.parsing import categories, employment
from scraper.parsing.detect import detect_level, detect_work_mode, detect_remote, CONTRACT_ORDER, detect_contracts
from scraper.parsing.salary import HOURS_PER_MONTH, DAYS_PER_MONTH, format_salary
from scraper.parsing.textutil import clean, norm, company_core, canonical_url, pack


#: extra cities from config.json ("extra_cities") – set by runner/db
EXTRA_CITIES: dict = {}


@dataclass
class Offer:
    source: str
    title: str
    url: str
    company: str = ""
    location: str = ""
    remote: bool = False
    salary_min: Optional[float] = None
    salary_max: Optional[float] = None
    salary_currency: str = ""
    salary_period: str = ""          # month / hour / day / year
    salary_text: str = ""
    level: str = ""                  # junior / mid / senior / ""
    published_at: str = ""           # ISO 8601
    tags: list[str] = field(default_factory=list)   # technologies / skills
    keywords: list[str] = field(default_factory=list)  # our phrases that match
    contracts: list[str] = field(default_factory=list)  # uop / b2b / zlecenie / dzielo / staz
    employment: list[str] = field(default_factory=list)  # full / part / temp (working time)
    work_mode: str = ""              # remote / hybrid / office / "" (unknown); remote=True = remote work is possible
    company_url: str = ""            # link to the offer / application on the employer's site (if the board provides it)

    # --- computed fields ---
    @property
    def uid(self) -> str:
        return hashlib.sha1(f"{self.source}|{canonical_url(self.url)}".encode()).hexdigest()[:16]

    @property
    def dup_key(self) -> str:
        """Key for detecting the same offer on several boards."""
        return f"{norm(self.title)}|{norm(company_core(self.company))}" if self.company else ""

    def _fill_detected(self) -> None:
        """What the board left empty, read from the title and location."""
        if not self.level:
            self.level = detect_level(self.title)
        if not self.remote:
            self.remote = detect_remote(f"{self.title} {self.location}")
        if not self.work_mode:
            self.work_mode = detect_work_mode(bool(self.remote), f"{self.title} {self.location}")
        if not self.salary_text and self.salary_min:
            self.salary_text = format_salary(self)

    def finalize(self) -> "Offer":
        self.title = clean(self.title)
        self.company = clean(self.company)
        self.location = clean(self.location)
        self.url = canonical_url(self.url)
        self._fill_detected()
        self.tags = list(dict.fromkeys(t.strip() for t in self.tags if t and t.strip()))[:15]
        self.contracts = sorted({*self.contracts, *detect_contracts(" | ".join([self.title, self.salary_text, *self.tags]))},
                                key=CONTRACT_ORDER.index)
        listing_text = " | ".join([self.title, self.salary_text, *self.tags])
        self.employment = sorted({*self.employment, *employment.detect(listing_text)}, key=employment.ORDER.index)
        return self

    def monthly_range(self) -> tuple[Optional[float], Optional[float]]:
        mult = {"hour": HOURS_PER_MONTH, "day": DAYS_PER_MONTH, "year": 1 / 12}.get(self.salary_period, 1)
        lo = self.salary_min * mult if self.salary_min else None
        hi = self.salary_max * mult if self.salary_max else lo
        return (round(lo) if lo else None, round(hi) if hi else None)

    def to_row(self) -> dict:
        d = asdict(self)
        d["uid"] = self.uid
        d["dup_key"] = self.dup_key
        d["tags"] = ", ".join(self.tags)
        d["keywords"] = ", ".join(self.keywords)
        d["salary_month_min"], d["salary_month_max"] = self.monthly_range()
        d["remote"] = int(bool(self.remote))
        d["contract"] = pack(self.contracts)
        d["employment"] = pack(self.employment)
        d["voivodeship"] = pack(geo.voivodeships(self.location, EXTRA_CITIES))
        d["abroad"] = int(geo.is_abroad(self.location, EXTRA_CITIES))
        d.update(categories.columns(self.title, self.tags))
        d.pop("contracts", None)
        return d
