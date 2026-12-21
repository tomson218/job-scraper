"""The start of a calendar invite (text/calendar, RFC 5545) in the user's time zone – the surest interview date."""
from __future__ import annotations

import re
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from scraper.common.predicates import is_none

_DTSTART = re.compile(r"^DTSTART((?:;[^:\r\n]*)?):(\d{8})(T\d{6})?(Z?)", re.M)
_TZID = re.compile(r"TZID=([^;:]+)")
DATE_FORMAT, DATE_TIME_FORMAT = "%Y%m%d", "%Y%m%dT%H%M%S"


def _unfolded(ics: str) -> str:
    """A long line continues on the next one after a space or a tab."""
    return re.sub(r"\r?\n[ \t]", "", ics)


def _zone(name: str) -> timezone | ZoneInfo | None:
    try:
        return ZoneInfo(name.strip('"'))
    except (ZoneInfoNotFoundError, ValueError):
        return None


def _source_zone(params: str, utc_mark: str) -> timezone | ZoneInfo | None:
    """Z = UTC; TZID=... = that zone; neither = a "floating" time, already the local one."""
    if utc_mark:
        return timezone.utc
    tzid = _TZID.search(params)
    return _zone(tzid.group(1)) if tzid else None


def _local(start: datetime, source, time_zone: str) -> datetime:
    target = _zone(time_zone)
    if is_none(source) or is_none(target):
        return start
    return start.replace(tzinfo=source).astimezone(target)


def start(ics: str, time_zone: str) -> str:
    """"YYYY-MM-DDTHH:MM" (an all-day event: "YYYY-MM-DD"), "" when the invite has no start."""
    m = _DTSTART.search(_unfolded(ics))
    if m is None:
        return ""
    if not m.group(3):
        return datetime.strptime(m.group(2), DATE_FORMAT).date().isoformat()
    naive = datetime.strptime(m.group(2) + m.group(3), DATE_TIME_FORMAT)
    return _local(naive, _source_zone(m.group(1), m.group(4)), time_zone).strftime("%Y-%m-%dT%H:%M")
