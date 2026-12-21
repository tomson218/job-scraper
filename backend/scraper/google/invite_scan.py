"""Interview invitations in the user's Gmail → suggestions the user accepts (interview date + calendar) or dismisses.

Only recent e-mails with interview words are read (read-only), and only those naming a company the user applied to
become suggestions. Nothing is changed in Gmail and nothing read is sent anywhere.
"""
from __future__ import annotations

import re
from typing import Callable
from zoneinfo import ZoneInfo

from scraper.google import gmail, invite_dates, invite_ics, mail_parts
from scraper.google.api_client import GoogleApi
from scraper.storage import db_google, db_suggestions

QUERY_WORDS = ("interview", "rozmowa", "rozmowę", "rozmowy", "rozmowie", "spotkanie", "spotkania", "rekrutacja",
               "rekrutacyjne", "rekrutacyjną", "rekrutacyjnej", "zaproszenie", "zapraszamy", "invitation", "invite",
               "filename:ics")
MAX_MESSAGES = 40
SNIPPET_LENGTH = 300
#: words of a company name that say nothing about which company it is
LEGAL_WORDS = {"sp", "z", "o", "oo", "s", "a", "sa", "spółka", "spolka", "akcyjna", "komandytowa", "jawna", "ltd",
               "inc", "llc", "gmbh", "group", "grupa", "polska", "poland", "the", "co", "plc", "sk", "k"}
MIN_NAME_LENGTH = 3


def query(days: int) -> str:
    return f"newer_than:{int(days)}d -from:me -in:sent ({' OR '.join(QUERY_WORDS)})"


def _words(text: str) -> list[str]:
    return re.findall(r"[0-9a-ząćęłńóśźż]+", text.lower())


def company_key(company: str) -> str:
    """"Acme Software Sp. z o.o." → "acme software"; what is looked for in the e-mail."""
    return " ".join(w for w in _words(company) if w not in LEGAL_WORDS)


def is_specific(key: str) -> bool:
    return len(key) >= MIN_NAME_LENGTH


def _domain(sender: str) -> str:
    """"HR <jobs@acme-software.pl>" → "acmesoftwarepl" (the sender's domain without separators)."""
    return "".join(_words(sender.rpartition("@")[2]))


def is_in_text(key: str, words: str) -> bool:
    return f" {key} " in words


def is_in_domain(key: str, domain: str) -> bool:
    return key.replace(" ", "") in domain


def is_named(key: str, words: str, domain: str) -> bool:
    return is_specific(key) and (is_in_text(key, words) or is_in_domain(key, domain))


def match_offer(offers: list[dict], sender: str, text: str) -> dict | None:
    """The applied offer whose company the e-mail names (in its words or the sender's domain) – the longest name
    wins ("Acme Cloud" over "Acme")."""
    words, domain = f" {' '.join(_words(f'{sender} {text}'))} ", _domain(sender)
    keyed = [(company_key(o["company"]), o) for o in offers]
    named = [(key, o) for key, o in keyed if is_named(key, words, domain)]
    return max(named, key=lambda pair: len(pair[0]))[1] if named else None


def _invite_text(api: GoogleApi, message_id: str, part: dict) -> str:
    aid = mail_parts.attachment_id(part)
    return mail_parts.decode(gmail.attachment(api, message_id, aid)) if aid else mail_parts.inline_calendar(part)


def _from_invite(api: GoogleApi, msg: dict, time_zone: str) -> str:
    starts = (invite_ics.start(_invite_text(api, msg["id"], p), time_zone) for p in mail_parts.calendar_parts(msg))
    return next((s for s in starts if s), "")


def interview_at(api: GoogleApi, msg: dict, text: str, time_zone: str) -> str:
    """The invite's start when there is one, otherwise the date named in the text."""
    received = mail_parts.received(msg).astimezone(ZoneInfo(time_zone))
    return _from_invite(api, msg, time_zone) or invite_dates.find(text, received)


def is_already_saved(offer: dict, found: str) -> bool:
    return bool(found) and (offer.get("interview_at") or "") == found


def _suggestion(api: GoogleApi, msg: dict, offers: list[dict], time_zone: str) -> dict | None:
    subject, sender = mail_parts.header(msg, "Subject"), mail_parts.header(msg, "From")
    text = f"{subject}\n{mail_parts.text(msg)}"
    offer = match_offer(offers, sender, text)
    if offer is None:
        return None
    found = interview_at(api, msg, text, time_zone)
    if is_already_saved(offer, found):
        return None
    return {"message_id": msg["id"], "uid": offer["uid"], "interview_at": found, "subject": subject[:SNIPPET_LENGTH],
            "sender": sender[:SNIPPET_LENGTH], "snippet": str(msg.get("snippet") or "")[:SNIPPET_LENGTH],
            "received_at": mail_parts.received(msg).isoformat(timespec="seconds")}


def scan(api: GoogleApi, days: int, time_zone: str, log: Callable[[str], None]) -> dict:
    """Reads the recent invitations and stores new suggestions. Returns {"messages", "suggested"}."""
    offers = db_google.applied_offers(api.user_id)
    if not offers:
        return {"messages": 0, "suggested": 0}
    ids = gmail.search(api, query(days), MAX_MESSAGES)
    found = [_suggestion(api, gmail.message(api, mid), offers, time_zone) for mid in ids]
    added = sum(db_suggestions.add(api.user_id, s) for s in found if s)
    log(f"Google: read {len(ids)} e-mails, {added} new interview suggestions")
    return {"messages": len(ids), "suggested": added}
