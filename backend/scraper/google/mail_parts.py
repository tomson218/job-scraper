"""Reading a Gmail API message (format=full): headers, text, calendar invites, when it arrived."""
from __future__ import annotations

import base64
from datetime import datetime, timezone

from bs4 import BeautifulSoup

PLAIN, HTML, CALENDAR = "text/plain", "text/html", "text/calendar"


def decode(data: str) -> str:
    """Gmail sends bodies as base64url without padding."""
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4)).decode("utf-8", "replace")


def _flat(part: dict) -> list[dict]:
    return [part, *(p for child in part.get("parts") or [] for p in _flat(child))]


def parts(msg: dict) -> list[dict]:
    return _flat(msg.get("payload") or {})


def header(msg: dict, name: str) -> str:
    found = [h["value"] for h in (msg.get("payload") or {}).get("headers") or [] if h["name"].lower() == name.lower()]
    return found[0] if found else ""


def _inline(part: dict) -> str:
    return decode((part.get("body") or {}).get("data") or "")


def _of_type(msg: dict, mime: str) -> list[str]:
    return [_inline(p) for p in parts(msg) if p.get("mimeType") == mime]


def _html_text(html: str) -> str:
    return BeautifulSoup(html, "html.parser").get_text(" ")


def text(msg: dict) -> str:
    """The plain-text body; when the e-mail is HTML only, the text of the HTML."""
    plain = _of_type(msg, PLAIN)
    return "\n".join(plain) if plain else "\n".join(_html_text(h) for h in _of_type(msg, HTML))


def is_calendar(part: dict) -> bool:
    return part.get("mimeType") == CALENDAR or str(part.get("filename") or "").lower().endswith(".ics")


def calendar_parts(msg: dict) -> list[dict]:
    """Invite parts: each has its data inline (body.data) or as an attachment (body.attachmentId)."""
    return [p for p in parts(msg) if is_calendar(p)]


def inline_calendar(part: dict) -> str:
    return _inline(part)


def attachment_id(part: dict) -> str:
    return str((part.get("body") or {}).get("attachmentId") or "")


def received(msg: dict) -> datetime:
    """When Gmail received the message (internalDate, milliseconds since 1970)."""
    return datetime.fromtimestamp(int(msg.get("internalDate") or 0) / 1000, tz=timezone.utc)
