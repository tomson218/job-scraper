"""Shared offer model and helpers (level, remote work, salary, phrase matching)."""
from __future__ import annotations

import hashlib
import re
import unicodedata
from dataclasses import dataclass, field, asdict
from datetime import datetime, timezone
from typing import Optional

from .config import keyword_variants, keyword_label
from . import geo

#: extra cities from config.json ("extra_cities") – set by runner/db
EXTRA_CITIES: dict = {}

# How many hours per month we assume when converting hourly / daily rates
HOURS_PER_MONTH = 168
DAYS_PER_MONTH = 21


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

    def finalize(self) -> "Offer":
        self.title = clean(self.title)
        self.company = clean(self.company)
        self.location = clean(self.location)
        self.url = canonical_url(self.url)
        if not self.level:
            self.level = detect_level(self.title)
        if not self.remote:
            self.remote = detect_remote(f"{self.title} {self.location}")
        if not self.work_mode:
            self.work_mode = detect_work_mode(bool(self.remote), f"{self.title} {self.location}")
        if not self.salary_text and self.salary_min:
            self.salary_text = format_salary(self)
        self.tags = list(dict.fromkeys(t.strip() for t in self.tags if t and t.strip()))[:15]
        self.contracts = sorted({*self.contracts, *detect_contracts(" | ".join([self.title, self.salary_text, *self.tags]))},
                                key=CONTRACT_ORDER.index)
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
        d["voivodeship"] = pack(geo.voivodeships(self.location, EXTRA_CITIES))
        d["abroad"] = int(geo.is_abroad(self.location, EXTRA_CITIES))
        d.pop("contracts", None)
        return d


# ----------------------------------------------------------------- text
def clean(s) -> str:
    if s is None:
        return ""
    return re.sub(r"\s+", " ", str(s)).strip()


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", (s or "").lower())
    s = "".join(c for c in s if not unicodedata.combining(c)).replace("ł", "l")
    s = re.sub(r"\((m|k|f|x)[/ ]*(k|m|x|f)?[/ ]*(x|n)?\)", " ", s)    # (k/m/x)
    return re.sub(r"[^a-z0-9#+]+", " ", s).strip()


def company_core(s: str) -> str:
    s = norm(s)
    return re.sub(r"\b(sp|z|o|oo|s a|sa|spolka|sk|gmbh|ltd|inc|llc|poland|polska)\b", " ", s).strip()


def canonical_url(url: str) -> str:
    url = (url or "").strip()
    # strip tracking parameters (searchId, s=, trk, refId...) – keep the path
    if "remotive.com" in url:
        return url.split("#")[0]
    url = url.split("?")[0].split("#")[0].rstrip("/")
    if "olx.pl" in url:
        # OLX serves the same ad as /d/oferta/..., or as /oferta/..., sometimes from m.olx.pl
        # and with a ";promoted" suffix – without normalisation every refresh created a "new" offer
        url = re.sub(r"^https?://(www\.|m\.)?olx\.pl", "https://www.olx.pl", url)
        url = url.replace("/d/oferta/", "/oferta/").split(";")[0]
    return url


# ----------------------------------------------------------------- heuristics
_JUNIOR = re.compile(r"\b(junior|jr\.?|młodsz\w*|mlodsz\w*|staż\w*|staz\w*|stażyst\w*|praktyk\w*|intern\w*|trainee|entry[- ]level|absolwent\w*|graduate)\b", re.I)
_SENIOR = re.compile(r"\b(senior|sr\.?|starsz\w*|lead|principal|staff|head of|ekspert\w*|expert)\b", re.I)
_MID = re.compile(r"\b(mid|regular|średni\w*)\b", re.I)


def detect_level(title: str) -> str:
    if _JUNIOR.search(title or ""):
        return "junior"
    if _SENIOR.search(title or ""):
        return "senior"
    if _MID.search(title or ""):
        return "mid"
    return ""


def normalize_level(raw: str) -> str:
    r = (raw or "").lower()
    if any(x in r for x in ("junior", "trainee", "intern", "entry")):
        return "junior"
    if any(x in r for x in ("mid", "regular")):
        return "mid"
    if any(x in r for x in ("senior", "lead", "expert", "manager", "head", "c_level")):
        return "senior"
    return ""


def detect_work_mode(remote: bool, text: str) -> str:
    """remote (fully remote possible) / hybrid / office / "" – from the board flag or the location text."""
    if remote:
        return "remote"
    if re.search(r"hybryd\w*|hybrid", text or "", re.I):
        return "hybrid"
    if re.search(r"stacjonarn\w*|on-?site|full-office", text or "", re.I):
        return "office"
    return ""


def detect_remote(text: str) -> bool:
    return bool(re.search(r"\b(zdaln\w*|remote|home office|praca z domu|100% remote)\b", text or "", re.I))


def to_float(v) -> Optional[float]:
    if v is None or v == "":
        return None
    if isinstance(v, (int, float)):
        return float(v) if v > 0 else None
    s = re.sub(r"[^\d,.]", "", str(v).replace("\xa0", "")).replace(",", ".")
    try:
        f = float(s)
        return f if f > 0 else None
    except ValueError:
        return None


def parse_salary_text(text: str) -> tuple[Optional[float], Optional[float], str, str]:
    """'12 000–18 000 zł brutto / mies.' -> (12000, 18000, 'PLN', 'month')"""
    if not text:
        return None, None, "", ""
    t = text.replace("\xa0", " ").replace(" ", " ")
    nums = [to_float(n.replace(" ", "")) for n in re.findall(r"\d[\d .,]*\d|\d", t)]
    nums = [n for n in nums if n and n >= 10]
    if not nums:
        return None, None, "", ""
    cur = "PLN"
    for code, pat in (("EUR", r"€|eur"), ("USD", r"\$|usd"), ("GBP", r"£|gbp"), ("CHF", r"chf"), ("PLN", r"zł|pln|zl")):
        if re.search(pat, t, re.I):
            cur = code
            break
    tl = t.lower()
    if re.search(r"godz|/h\b|hour|per h", tl):
        period = "hour"
    elif re.search(r"dzie|/d\b|day", tl):
        period = "day"
    elif re.search(r"rok|year|annual|/yr|rocz", tl):
        period = "year"
    else:
        period = "month"
    return nums[0], (nums[1] if len(nums) > 1 else None), cur, period


def format_salary(o: Offer) -> str:
    def f(x):
        return f"{x:,.0f}".replace(",", " ")
    unit = {"hour": "/h", "day": "/dzień", "year": "/rok"}.get(o.salary_period, "/mies.")
    rng = f(o.salary_min) if not o.salary_max or o.salary_max == o.salary_min else f"{f(o.salary_min)}–{f(o.salary_max)}"
    return f"{rng} {o.salary_currency or 'PLN'}{unit}"


def match_keywords(text: str, keyword_entries: list[str]) -> list[str]:
    """Returns labels of config phrases that match the text (title + tags)."""
    t = " " + (text or "").lower() + " "
    found = []
    for entry in keyword_entries:
        for v in keyword_variants(entry):
            vl = v.lower()
            # short / single-word phrases are matched as a whole "word"
            if len(vl) <= 4 or re.fullmatch(r"[\w#+.]+", vl):
                pat = r"(?<![a-z0-9])" + re.escape(vl) + r"(?![a-z0-9#+])"
                if re.search(pat, t):
                    found.append(keyword_label(entry))
                    break
            elif vl in t:
                found.append(keyword_label(entry))
                break
    return found


CONTRACT_ORDER = ["uop", "b2b", "zlecenie", "dzielo", "staz"]
CONTRACT_LABELS = {"uop": "UoP", "b2b": "B2B", "zlecenie": "Mandate", "dzielo": "Specific-task", "staz": "Internship"}
_CONTRACT_RX = [
    ("uop", re.compile(r"\buop\b|umow\w* o prac|permanent|contract of employment|employment contract", re.I)),
    ("b2b", re.compile(r"\bb2b\b|business[- ]to[- ]business", re.I)),
    ("zlecenie", re.compile(r"zleceni\w*|\bmandate\b|mandate[_ ]contract|contract of mandate", re.I)),
    ("dzielo", re.compile(r"o dzie[łl]o|\buod\b|specific[-_ ]task|contract for specific", re.I)),
    ("staz", re.compile(r"\bsta[żz]\w*|praktyk\w*|\bintern(ship)?\b|\btrainee\b", re.I)),
]


def detect_contracts(text: str) -> list[str]:
    """Contract types from tags / title / salary description. Empty list = no information."""
    out = []
    for key, rx in _CONTRACT_RX:
        if rx.search(text or ""):
            out.append(key)
    return out


def pack(values) -> str:
    """['uop','b2b'] -> ',uop,b2b,' (easy SQL filtering with LIKE '%,uop,%')."""
    vals = [v for v in values if v]
    return f",{','.join(vals)}," if vals else ""


def unpack(s: str) -> list[str]:
    return [x for x in (s or "").split(",") if x]


def is_excluded(title: str, exclude: list[str]) -> bool:
    t = (title or "").lower()
    return any(x.strip() and x.strip().lower() in t for x in exclude or [])


def iso(v) -> str:
    """Converts various date formats (ms epoch, s epoch, ISO) to ISO 8601 UTC."""
    if v in (None, ""):
        return ""
    try:
        if isinstance(v, (int, float)) or (isinstance(v, str) and v.isdigit()):
            x = float(v)
            if x > 1e12:
                x /= 1000
            return datetime.fromtimestamp(x, tz=timezone.utc).isoformat(timespec="seconds")
        s = str(v).strip().replace("Z", "+00:00")
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat(timespec="seconds")
    except Exception:
        return ""


def work_mode_from(modes: str, remote: bool) -> str:
    """Work mode from the board's list of modes (lower case, joined with spaces)."""
    if remote:
        return "remote"
    if "hybr" in modes:
        return "hybrid"
    if "stacjonar" in modes or "office" in modes:
        return "office"
    return ""
