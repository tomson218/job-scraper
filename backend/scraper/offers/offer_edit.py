"""An admin's correction of a shared offer: which fields can be changed, their checks, and the columns derived from them.

Only an admin edits offers (see scraper/accounts/users.py). The uid, board and link stay – they say which offer of the
job board this is. Edited columns are remembered (offers.edited_fields), so the next fetch does not undo the correction.
"""
from __future__ import annotations

import re

from scraper.common.predicates import is_none, is_present, is_string
from scraper.parsing import geo, models
from scraper.parsing.textutil import pack

#: text fields: longest value allowed
TEXT_FIELDS = {"title": 300, "company": 200, "location": 400, "salary_text": 200, "salary_currency": 10}
NUMBER_FIELDS = ("salary_min", "salary_max")
CHOICE_FIELDS = {"level": ("", "junior", "mid", "senior"),
                 "salary_period": ("", "month", "hour", "day", "year"),
                 "work_mode": ("", "remote", "hybrid", "office")}
EDITABLE = (*TEXT_FIELDS, *NUMBER_FIELDS, *CHOICE_FIELDS, "remote", "company_url")
MAX_URL_LENGTH = 1000
_SALARY_FIELDS = ("salary_min", "salary_max", "salary_period")


class EditError(ValueError):
    """The correction cannot be saved; the message is shown to the admin."""


def is_editable(field: str) -> bool:
    return field in EDITABLE


def is_text_field(field: str) -> bool:
    return field in TEXT_FIELDS


def is_number_field(field: str) -> bool:
    return field in NUMBER_FIELDS


def is_choice_field(field: str) -> bool:
    return field in CHOICE_FIELDS


def is_remote_field(field: str) -> bool:
    return field == "remote"


def is_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def is_non_negative(value: float) -> bool:
    return value >= 0


def is_web_link(url: str) -> bool:
    return re.match(r"https?://", url) is not None


def is_salary_change(changes: dict) -> bool:
    return any(f in changes for f in _SALARY_FIELDS)


def is_location_change(changes: dict) -> bool:
    return "location" in changes


def is_range_reversed(low: object, high: object) -> bool:
    return is_number(low) and is_number(high) and low > high


def _text(field: str, value: object) -> str:
    if not is_string(value):
        raise EditError(f"{field} must be text")
    clean = value.strip()
    if len(clean) > TEXT_FIELDS[field]:
        raise EditError(f"{field} can have at most {TEXT_FIELDS[field]} characters")
    if field == "title" and not is_present(clean):
        raise EditError("the title cannot be empty")
    return clean


def _number(field: str, value: object) -> float | None:
    if is_none(value):
        return None
    if not (is_number(value) and is_non_negative(value)):
        raise EditError(f"{field} must be a number of at least 0 (or null)")
    return float(value)


def _choice(field: str, value: object) -> str:
    if value not in CHOICE_FIELDS[field]:
        raise EditError(f"{field} must be one of: {', '.join(repr(c) for c in CHOICE_FIELDS[field])}")
    return str(value)


def _link(value: object) -> str:
    url = value.strip() if is_string(value) else None
    if is_none(url) or len(url) > MAX_URL_LENGTH or (is_present(url) and not is_web_link(url)):
        raise EditError("the link must start with http:// or https://")
    return url


def _checked(field: str, value: object):
    if is_text_field(field):
        return _text(field, value)
    if is_number_field(field):
        return _number(field, value)
    if is_choice_field(field):
        return _choice(field, value)
    if is_remote_field(field):
        return 1 if value else 0
    return _link(value)


def validate(body: dict) -> dict:
    """The fields to change, checked and cleaned. Raises EditError (unknown field, bad value, nothing to change)."""
    unknown = sorted(k for k in body if not is_editable(k))
    if is_present(unknown):
        raise EditError(f"these fields cannot be edited: {', '.join(unknown)}")
    if not is_present(body):
        raise EditError(f"give at least one of: {', '.join(EDITABLE)}")
    return {field: _checked(field, value) for field, value in body.items()}


def columns(current: dict, changes: dict) -> dict:
    """Every column to write: the changes plus what is computed from them (monthly pay, voivodeships, abroad)."""
    merged = {**current, **changes}
    if is_range_reversed(merged.get("salary_min"), merged.get("salary_max")):
        raise EditError("the lowest salary cannot be higher than the highest")
    result = dict(changes)
    if is_salary_change(changes):
        pay = models.Offer("", "", "", salary_min=merged.get("salary_min"), salary_max=merged.get("salary_max"),
                           salary_period=merged.get("salary_period") or "")
        result["salary_month_min"], result["salary_month_max"] = pay.monthly_range()
    if is_location_change(changes):
        location = merged.get("location") or ""
        result["voivodeship"] = pack(geo.voivodeships(location, models.EXTRA_CITIES))
        result["abroad"] = int(geo.is_abroad(location, models.EXTRA_CITIES))
    return result
