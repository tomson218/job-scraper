"""The interview date and time named in an e-mail's free text, in Polish or English.

"zapraszamy na rozmowę 22.12 o 14:30", "w czwartek o godz. 10", "on 3 January at 2 pm", "2026-12-22 10:00"...
The time is found first and cut out, so "o 14.30" is never read as the date 14.30. Only the first date and the first
time count; a date without a year is the next one on or after the day the e-mail came. Unsure findings are only
suggestions – the user confirms or corrects them in the panel.
"""
from __future__ import annotations

import re
from datetime import date, datetime, timedelta
from typing import Callable

MONTHS = {
    "stycznia": 1, "lutego": 2, "marca": 3, "kwietnia": 4, "maja": 5, "czerwca": 6, "lipca": 7, "sierpnia": 8,
    "września": 9, "wrzesnia": 9, "października": 10, "pazdziernika": 10, "listopada": 11, "grudnia": 12,
    "january": 1, "february": 2, "march": 3, "april": 4, "may": 5, "june": 6, "july": 7, "august": 8,
    "september": 9, "october": 10, "november": 11, "december": 12,
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "jun": 6, "jul": 7, "aug": 8, "sep": 9, "sept": 9, "oct": 10, "nov": 11,
    "dec": 12,
}
WEEKDAYS = {
    "poniedziałek": 0, "poniedzialek": 0, "wtorek": 1, "środa": 2, "środę": 2, "sroda": 2, "srode": 2,
    "czwartek": 3, "piątek": 4, "piatek": 4, "sobota": 5, "sobotę": 5, "sobote": 5, "niedziela": 6, "niedzielę": 6,
    "niedziele": 6, "monday": 0, "tuesday": 1, "wednesday": 2, "thursday": 3, "friday": 4, "saturday": 5, "sunday": 6,
}
_MONTH_NAMES = "|".join(sorted(MONTHS, key=len, reverse=True))
_WEEKDAY_NAMES = "|".join(sorted(WEEKDAYS, key=len, reverse=True))
_HOUR = r"([01]?\d|2[0-3])"
_MINUTE = r"([0-5]\d)"

_AM_PM = re.compile(rf"\b{_HOUR}(?:[:.]{_MINUTE})?\s*(am|pm)\b", re.I)
_CLOCK = re.compile(rf"\b{_HOUR}:{_MINUTE}\b")
_AT_HOUR = re.compile(rf"(?:\bo\s+(?:godz(?:\.|inie)?\s*)?|\bgodz(?:\.|inie)?\s*|\bat\s+){_HOUR}(?:[.:]{_MINUTE})?\b",
                      re.I)
_ISO = re.compile(r"\b(20\d\d)-(\d\d)-(\d\d)\b")
_NUMERIC = re.compile(r"\b(\d{1,2})[./](\d{1,2})(?:[./](20\d\d))?\b")
_DAY_MONTH = re.compile(rf"\b(\d{{1,2}})\s+({_MONTH_NAMES})\b", re.I)
_MONTH_DAY = re.compile(rf"\b({_MONTH_NAMES})\.?\s+(\d{{1,2}})(?:st|nd|rd|th)?\b", re.I)
_WEEKDAY = re.compile(rf"\b({_WEEKDAY_NAMES})\b", re.I)
_TOMORROW = re.compile(r"\b(jutro|tomorrow)\b", re.I)


def _minute(m: re.Match) -> int:
    return int(m.group(2) or 0)


def _am_pm_hour(m: re.Match) -> int:
    return int(m.group(1)) % 12 + (12 if m.group(3).lower() == "pm" else 0)


#: (pattern, hour of the match) – the most certain first
_TIMES: tuple[tuple[re.Pattern, Callable[[re.Match], int]], ...] = (
    (_AM_PM, _am_pm_hour), (_CLOCK, lambda m: int(m.group(1))), (_AT_HOUR, lambda m: int(m.group(1))))


def find_time(text: str) -> tuple[str, str]:
    """("HH:MM", the text without it) – ("", text) when no time is named."""
    for pattern, hour in _TIMES:
        m = pattern.search(text)
        if m:
            return f"{hour(m):02d}:{_minute(m):02d}", text[:m.start()] + " " + text[m.end():]
    return "", text


def _upcoming(day: int, month: int, received: date) -> date:
    """A date without a year: this year's, or next year's when this year's is already past."""
    found = date(received.year, month, day)
    return found if found >= received - timedelta(days=1) else found.replace(year=received.year + 1)


def _numeric(m: re.Match, received: date) -> date:
    if m.group(3):
        return date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
    return _upcoming(int(m.group(1)), int(m.group(2)), received)


def _weekday(m: re.Match, received: date) -> date:
    ahead = (WEEKDAYS[m.group(1).lower()] - received.weekday()) % 7 or 7
    return received + timedelta(days=ahead)


#: (pattern, its date) – the most certain first
_DATES: tuple[tuple[re.Pattern, Callable[[re.Match, date], date]], ...] = (
    (_ISO, lambda m, _r: date(int(m.group(1)), int(m.group(2)), int(m.group(3)))),
    (_DAY_MONTH, lambda m, r: _upcoming(int(m.group(1)), MONTHS[m.group(2).lower()], r)),
    (_MONTH_DAY, lambda m, r: _upcoming(int(m.group(2)), MONTHS[m.group(1).lower()], r)),
    (_NUMERIC, _numeric),
    (_WEEKDAY, _weekday),
    (_TOMORROW, lambda _m, r: r + timedelta(days=1)),
)


def _date_of(m: re.Match, convert: Callable[[re.Match, date], date], received: date) -> date | None:
    try:
        return convert(m, received)
    except ValueError:  # e.g. 31.02
        return None


def _first(found) -> date | None:
    return next((d for d in found if d), None)


def find_date(text: str, received: date) -> date | None:
    """The first real date of the most certain pattern that has one."""
    return _first(_first(_date_of(m, convert, received) for m in pattern.finditer(text))
                  for pattern, convert in _DATES)


def find(text: str, received: datetime) -> str:
    """"YYYY-MM-DDTHH:MM", only "YYYY-MM-DD" when no time is named, or "" when no date is."""
    time, rest = find_time(text)
    day = find_date(rest, received.date())
    if day is None:
        return ""
    return f"{day.isoformat()}T{time}" if time else day.isoformat()
