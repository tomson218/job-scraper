"""Parsing and formatting salaries."""
from __future__ import annotations

import re
from typing import TYPE_CHECKING, Optional

if TYPE_CHECKING:
    from scraper.parsing.models import Offer

# How many hours per month we assume when converting hourly / daily rates
HOURS_PER_MONTH = 168
DAYS_PER_MONTH = 21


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
