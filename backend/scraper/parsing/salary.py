"""Parsing and formatting salaries."""
from __future__ import annotations

import re
from typing import TYPE_CHECKING, Optional

if TYPE_CHECKING:
    from scraper.parsing.models import Offer

# How many hours per month we assume when converting hourly / daily rates
HOURS_PER_MONTH = 168
DAYS_PER_MONTH = 21


def is_blank(v) -> bool:
    return v is None or v == ""


def _positive(f: float) -> Optional[float]:
    return f if f > 0 else None


def to_float(v) -> Optional[float]:
    if is_blank(v):
        return None
    if isinstance(v, (int, float)):
        return _positive(float(v))
    s = re.sub(r"[^\d,.]", "", str(v).replace("\xa0", "")).replace(",", ".")
    try:
        return _positive(float(s))
    except ValueError:
        return None


#: checked in this order (the first one found wins; PLN when none)
_CURRENCIES = (("EUR", r"€|eur"), ("USD", r"\$|usd"), ("GBP", r"£|gbp"), ("CHF", r"chf"), ("PLN", r"zł|pln|zl"))
#: checked in this order on the lower-case text (month when none)
_PERIODS = (("hour", r"godz|/h\b|hour|per h"), ("day", r"dzie|/d\b|day"), ("year", r"rok|year|annual|/yr|rocz"))


def _amounts(t: str) -> list[float]:
    """The numbers of at least 10 in the text."""
    nums = [to_float(n.replace(" ", "")) for n in re.findall(r"\d[\d .,]*\d|\d", t)]
    return [n for n in nums if n and n >= 10]


def _currency(t: str) -> str:
    return next((code for code, pat in _CURRENCIES if re.search(pat, t, re.I)), "PLN")


def _period(t: str) -> str:
    tl = t.lower()
    return next((period for period, pat in _PERIODS if re.search(pat, tl)), "month")


def parse_salary_text(text: str) -> tuple[Optional[float], Optional[float], str, str]:
    """'12 000–18 000 zł brutto / mies.' -> (12000, 18000, 'PLN', 'month')"""
    if not text:
        return None, None, "", ""
    t = text.replace("\xa0", " ").replace("\u202f", " ")
    nums = _amounts(t)
    if not nums:
        return None, None, "", ""
    return nums[0], (nums[1] if len(nums) > 1 else None), _currency(t), _period(t)


def format_salary(o: Offer) -> str:
    def f(x):
        return f"{x:,.0f}".replace(",", " ")
    unit = {"hour": "/h", "day": "/dzień", "year": "/rok"}.get(o.salary_period, "/mies.")
    rng = f(o.salary_min) if not o.salary_max or o.salary_max == o.salary_min else f"{f(o.salary_min)}–{f(o.salary_max)}"
    return f"{rng} {o.salary_currency or 'PLN'}{unit}"
