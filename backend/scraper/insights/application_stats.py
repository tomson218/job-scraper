"""Application statistics: how many applications got a reply, an interview or a rejection (pure logic).

An application is an offer whose history has "applied", or something that only happens after applying (an interview,
a reminder, a reply). "Restored to new" takes it back – that is how an accidental click is undone.
"""
from __future__ import annotations

from itertools import groupby
from operator import itemgetter

#: events that mean an application was sent
APPLICATION_EVENTS = ("applied", "interview", "reminded", "replied")
#: answers from the company ("rejected" only counts once there is an application)
REPLY_EVENTS = ("replied", "interview", "rejected")
COUNTERS = ("applications", "replies", "interviews", "rejections", "waiting")


def _is_restore(event: str) -> bool:
    return event == "new"


def _is_application_event(event: str) -> bool:
    return event in APPLICATION_EVENTS


def _has_sent_cv(row: dict) -> bool:
    return bool(row["applied_cv"])


def _is_rejection(event: str) -> bool:
    return event == "rejected"


def _is_old_rejection(row: dict) -> bool:
    """Rejected after applying, before the history existed: only the CV sent shows the application."""
    return _is_rejection(row["event"]) and _has_sent_cv(row)


def _next_state(applied: bool, cv: str | None, after: set[str], row: dict) -> tuple[bool, str | None, set[str]]:
    """One history event: a restore starts over; from the application on, events and the CV sent are collected."""
    event = row["event"]
    if _is_restore(event):
        return False, None, set()
    applied = applied or _is_application_event(event) or _is_old_rejection(row)
    if applied:
        after.add(event)
        cv = row["cv"] or cv
    return applied, cv, after


def _application(rows: list[dict], cv: str | None, after: set[str]) -> dict:
    replied = any(e in after for e in REPLY_EVENTS)
    return {
        "source": rows[0]["source"],
        "cv": cv or rows[0]["applied_cv"],
        "applications": True,
        "replies": replied,
        "interviews": "interview" in after,
        "rejections": "rejected" in after,
        "waiting": not replied,
    }


def application_of(rows: list[dict]) -> dict | None:
    """The history of ONE offer (oldest first) -> its application, or None when nothing was sent."""
    applied, cv, after = False, None, set()
    for row in rows:
        applied, cv, after = _next_state(applied, cv, after, row)
    return _application(rows, cv, after) if applied else None


def _count(applications: list[dict]) -> dict:
    return {name: sum(a[name] for a in applications) for name in COUNTERS}


def _grouped(applications: list[dict], field: str) -> list[dict]:
    """Counters per value of `field`, the most applications first."""
    keys = {a[field] for a in applications}
    groups = [{"key": key, **_count([a for a in applications if a[field] == key])} for key in keys]
    return sorted(groups, key=lambda g: (-g["applications"], g["key"] or ""))


def summarize(events: list[dict]) -> dict:
    """Events of all offers, grouped by offer -> {total, by_source, by_cv}."""
    histories = (list(rows) for _, rows in groupby(events, key=itemgetter("uid")))
    found = (application_of(rows) for rows in histories)
    applications = [a for a in found if a]
    return {"total": _count(applications), "by_source": _grouped(applications, "source"),
            "by_cv": _grouped(applications, "cv")}
