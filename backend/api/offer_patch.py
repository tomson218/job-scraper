"""Checking the body of PATCH /api/offers/<uid>: what may be changed and the first problem with it."""
import re

from api.common import STATUSES
from api.session import ADMIN_ONLY, is_current_admin
from scraper.offers import ics
from scraper.common.predicates import is_none, is_present, is_string


def is_sent(key: str, body: dict) -> bool:
    return key in body


def has_status(body: dict) -> bool:
    return "status" in body


def has_starred(body: dict) -> bool:
    return "starred" in body


def has_applied_cv(body: dict) -> bool:
    return "applied_cv" in body


def has_company_url(body: dict) -> bool:
    return "company_url" in body


def has_interview_at(body: dict) -> bool:
    return "interview_at" in body


def is_date_time(value: object) -> bool:
    return is_string(value) and is_present(ics.parse(value))


def is_known_status(status: object) -> bool:
    return status in STATUSES


def is_profile_id(value: object) -> bool:
    return isinstance(value, str) and len(value) <= 64


def is_too_long_url(url: str) -> bool:
    return len(url) > 1000


def is_web_link(url: str) -> bool:
    return re.match(r"https?://", url.strip()) is not None


def is_optional_profile(value: object) -> bool:
    return is_none(value) or is_profile_id(value)


def is_optional_date_time(value: object) -> bool:
    return is_none(value) or is_date_time(value)


def is_valid_link(url: object) -> bool:
    """Empty, or an http(s) link of reasonable length."""
    return is_string(url) and not is_too_long_url(url) and (not is_present(url) or is_web_link(url))


def _status_problem(body: dict) -> str | None:
    return "invalid status" if has_status(body) and not is_known_status(body["status"]) else None


def _cv_problem(body: dict) -> str | None:
    return "invalid CV profile" if has_applied_cv(body) and not is_optional_profile(body["applied_cv"]) else None


def _interview_problem(body: dict) -> str | None:
    if has_interview_at(body) and not is_optional_date_time(body["interview_at"]):
        return "the interview date must look like 2026-12-31T14:30"
    return None


def _admin_problem(body: dict) -> str | None:
    """The employer link is shared by every account."""
    return ADMIN_ONLY if has_company_url(body) and not is_current_admin() else None


def _link_problem(body: dict) -> str | None:
    if has_company_url(body) and not is_valid_link(body["company_url"] or ""):
        return "the link must start with http:// or https://"
    return None


#: checked in this order; the first problem is the answer (HTTP status next to it)
_PATCH_CHECKS = ((_status_problem, 400), (_cv_problem, 400), (_interview_problem, 400), (_admin_problem, 403),
                 (_link_problem, 400))


_PATCH_FIELDS = ("status", "starred", "note", "applied_cv", "company_url", "interview_at")


def patch_problem(body: dict) -> tuple[str, int] | None:
    for check, status in _PATCH_CHECKS:
        message = check(body)
        if is_present(message):
            return message, status
    return None


def patch_fields(body: dict) -> dict:
    fields = {k: body[k] for k in _PATCH_FIELDS if is_sent(k, body)}
    if has_company_url(body):
        fields["company_url"] = (body["company_url"] or "").strip()
    return fields
