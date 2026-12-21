"""Google Calendar: one event per offer's interview in the user's primary calendar – created, moved, removed.

The event id is derived from the account and the offer, so saving the interview again updates the same event.
"""
from __future__ import annotations

import hashlib

from scraper.google.api_client import GoogleApi
from scraper.offers import ics

EVENTS = "https://www.googleapis.com/calendar/v3/calendars/primary/events"
NOT_FOUND, GONE = 404, 410
#: reminders like the .ics file: a day and an hour before
REMINDER_MINUTES = (24 * 60, 60)


def event_id(user_id: int, uid: str) -> str:
    """Google allows the letters a–v and digits (base32hex) – hexadecimal fits."""
    return "js" + hashlib.sha1(f"{user_id}:{uid}".encode("utf-8")).hexdigest()


def _summary(offer: dict) -> str:
    names = [offer["title"], offer.get("company") or ""]
    return "Interview: " + " – ".join(name for name in names if name)


def _local(value) -> str:
    return value.strftime("%Y-%m-%dT%H:%M:%S")


def event_body(offer: dict, start, time_zone: str) -> dict:
    """The time is the one the user typed, in their time zone."""
    return {
        "summary": _summary(offer),
        "description": f"Offer: {offer.get('url') or ''}",
        "start": {"dateTime": _local(start), "timeZone": time_zone},
        "end": {"dateTime": _local(start + ics.DURATION), "timeZone": time_zone},
        "status": "confirmed",  # brings back an event the user deleted in the calendar
        "reminders": {"useDefault": False,
                      "overrides": [{"method": "popup", "minutes": m} for m in REMINDER_MINUTES]},
    }


def is_missing(response) -> bool:
    return response.status_code == NOT_FOUND


def _upsert(api: GoogleApi, eid: str, body: dict) -> str:
    response = api.call("PUT", f"{EVENTS}/{eid}", json=body, allowed=(NOT_FOUND,))
    if is_missing(response):
        api.call("POST", EVENTS, json={**body, "id": eid})
        return "created"
    return "updated"


def _delete(api: GoogleApi, eid: str) -> str:
    api.call("DELETE", f"{EVENTS}/{eid}", allowed=(NOT_FOUND, GONE))
    return "removed"


def sync_interview(api: GoogleApi, offer: dict, time_zone: str) -> str:
    """The offer's interview_at → its event: "created" / "updated", or "removed" when the date was cleared."""
    eid = event_id(api.user_id, offer["uid"])
    start = ics.parse(offer.get("interview_at") or "")
    if start is None:
        return _delete(api, eid)
    return _upsert(api, eid, event_body(offer, start, time_zone))
