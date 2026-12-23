"""An interview as an iCalendar (.ics) file – RFC 5545."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

#: how interview_at is stored (the value of <input type="datetime-local">)
INPUT_FORMAT = "%Y-%m-%dT%H:%M"
ICS_FORMAT = "%Y%m%dT%H%M%S"
DURATION = timedelta(hours=1)
#: reminders shown by the calendar: a day and an hour before
ALARMS = ("-P1D", "-PT1H")
MAX_LINE_BYTES = 75


def parse(value: str) -> datetime | None:
    try:
        return datetime.strptime(value, INPUT_FORMAT)
    except ValueError:
        return None


def _escape(text: str) -> str:
    escaped = text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,")
    return " ".join(escaped.splitlines())


def _is_too_long(line: str) -> bool:
    return len(line.encode("utf-8")) > MAX_LINE_BYTES


def _fold(line: str) -> str:
    """Long lines continue on the next one after a space; a character is never cut in half."""
    parts = [""]
    for char in line:
        if _is_too_long(parts[-1] + char):
            parts.append(" ")
        parts[-1] += char
    return "\r\n".join(parts)


def _alarm(trigger: str, summary: str) -> list[str]:
    return ["BEGIN:VALARM", "ACTION:DISPLAY", f"DESCRIPTION:{summary}", f"TRIGGER:{trigger}", "END:VALARM"]


def _summary(offer: dict) -> str:
    names = [offer["title"], offer.get("company") or ""]
    return _escape("Interview: " + " – ".join(name for name in names if name))


def _alarms(summary: str) -> list[str]:
    return [line for trigger in ALARMS for line in _alarm(trigger, summary)]


def _folded(lines: list[str]) -> str:
    return "".join(_fold(line) + "\r\n" for line in lines)


def interview_event(offer: dict, start: datetime) -> str:
    """The time has no time zone ("floating"): the calendar shows exactly the hour the user typed."""
    summary = _summary(offer)
    url = offer.get("url") or ""
    stamp = datetime.now(timezone.utc).strftime(ICS_FORMAT)
    return _folded([
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//job-scraper//interview//EN",
        "BEGIN:VEVENT",
        f"UID:interview-{offer['uid']}@job-scraper",  # the same event is updated when imported again
        f"DTSTAMP:{stamp}Z",
        f"DTSTART:{start.strftime(ICS_FORMAT)}",
        f"DTEND:{(start + DURATION).strftime(ICS_FORMAT)}",
        f"SUMMARY:{summary}",
        f"DESCRIPTION:{_escape('Offer: ' + url)}",
        *_alarms(summary),
        "END:VEVENT",
        "END:VCALENDAR",
    ])
