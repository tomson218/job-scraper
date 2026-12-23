"""Gmail API: the account's address, sending a message, searching and reading messages."""
from __future__ import annotations

import base64
from email.message import EmailMessage

from scraper.google.api_client import GoogleApi

BASE = "https://gmail.googleapis.com/gmail/v1/users/me"


def address(api: GoogleApi) -> str:
    return str(api.json("GET", f"{BASE}/profile").get("emailAddress") or "")


def send(api: GoogleApi, msg: EmailMessage) -> None:
    raw = base64.urlsafe_b64encode(msg.as_bytes()).decode("ascii")
    api.call("POST", f"{BASE}/messages/send", json={"raw": raw})


def search(api: GoogleApi, query: str, limit: int) -> list[str]:
    """Ids of the newest messages matching a Gmail search (the same syntax as the search box)."""
    found = api.json("GET", f"{BASE}/messages", params={"q": query, "maxResults": limit})
    return [m["id"] for m in found.get("messages") or []]


def message(api: GoogleApi, message_id: str) -> dict:
    return api.json("GET", f"{BASE}/messages/{message_id}", params={"format": "full"})


def attachment(api: GoogleApi, message_id: str, attachment_id: str) -> str:
    """An attachment's base64url data (e.g. an invite.ics that is not inline)."""
    found = api.json("GET", f"{BASE}/messages/{message_id}/attachments/{attachment_id}")
    return str(found.get("data") or "")
