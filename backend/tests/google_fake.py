"""A fake Google for tests: answers requests by (method, URL part) and records every call. Tests never go online."""
from __future__ import annotations

import base64
import json
import time

from scraper.google import client_secret
from scraper.storage import db_google

CLIENT = {"installed": {"client_id": "id-123.apps.googleusercontent.com", "client_secret": "s3cret"}}
ME = "me@gmail.com"


class FakeResponse:
    def __init__(self, status_code: int = 200, body: dict | None = None):
        self.status_code = status_code
        self._body = body if body is not None else {}

    def json(self) -> dict:
        return self._body


class FakeGoogle:
    """`routes`: {("GET", "/profile"): (200, {...})} – the first route whose URL part is in the URL answers."""

    def __init__(self, routes: dict | None = None):
        self.routes = {("GET", "/profile"): (200, {"emailAddress": ME}), **(routes or {})}
        self.calls: list[tuple[str, str, dict]] = []

    def request(self, method: str, url: str, **kwargs) -> FakeResponse:
        self.calls.append((method, url, kwargs))
        found = [answer for (m, part), answer in self.routes.items() if m == method and part in url]
        status, body = found[0] if found else (404, {"error": {"message": "not found"}})
        return FakeResponse(status, body)

    def post(self, url: str, **kwargs) -> FakeResponse:
        return self.request("POST", url, **kwargs)

    def urls(self, method: str) -> list[str]:
        return [url for m, url, _ in self.calls if m == method]


def save_client(tmp_path) -> None:
    (tmp_path / client_secret.FILE_NAME).write_text(json.dumps(CLIENT), encoding="utf-8")


def connect(user_id: int, expires_in: float = 3600) -> None:
    """The account is connected with a fresh access token."""
    db_google.save_account(user_id, ME, "refresh-1", "access-1", time.time() + expires_in)


def b64(text: str) -> str:
    return base64.urlsafe_b64encode(text.encode("utf-8")).decode("ascii").rstrip("=")


def gmail_message(mid: str, sender: str, subject: str, body: str, received_ms: int = 1_766_400_000_000,
                  parts: list[dict] | None = None) -> dict:
    """A Gmail API message (format=full) with a text/plain part and optional extra parts."""
    plain = {"mimeType": "text/plain", "body": {"data": b64(body)}}
    return {"id": mid, "snippet": body[:50], "internalDate": str(received_ms),
            "payload": {"mimeType": "multipart/mixed", "headers": [{"name": "From", "value": sender},
                                                                  {"name": "Subject", "value": subject}],
                        "parts": [plain, *(parts or [])]}}
