"""Gmail: the top-offers e-mail and interview suggestions read from the inbox (a fake Google, never online)."""
from __future__ import annotations

import base64
from datetime import datetime, timezone
from email import message_from_bytes

import pytest
from conftest import USER
from google_fake import ME, FakeGoogle, b64, connect, gmail_message

from scraper.google import invite_scan, top_offers
from scraper.google.api_client import GoogleApi
from scraper.google.oauth import GoogleError
from scraper.parsing.models import Offer
from scraper.storage import db_state, db_suggestions

CFG = {"cv_profiles": [{"name": "Data", "skills": ["SQL", "Python", "Power BI"]}]}
#: Monday 21 December 2026, 9:00 UTC
RECEIVED_MS = int(datetime(2026, 12, 21, 9, tzinfo=timezone.utc).timestamp() * 1000)


def offer(title: str, company: str, n: int, tags: list[str] | None = None) -> Offer:
    return Offer("pracuj", title, f"https://p/{n}", company=company, location="Kraków", tags=tags or [])


def _sent(fake: FakeGoogle):
    raw = [kw["json"]["raw"] for m, url, kw in fake.calls if m == "POST" and url.endswith("/messages/send")]
    return [message_from_bytes(base64.urlsafe_b64decode(r)) for r in raw]


@pytest.fixture
def fake():
    connect(USER)
    return FakeGoogle({("POST", "/messages/send"): (200, {"id": "sent-1"})})


def test_top_offers_are_the_best_cv_matches_without_rejected_or_applied(seed, fake):
    best, good, rejected, applied = seed(
        offer("SQL Python Developer", "Alfa", 1, ["SQL", "Python", "Power BI"]),
        offer("SQL Developer", "Beta", 2, ["SQL", "Java", "C#", "Go"]),
        offer("SQL Python Analyst", "Gamma", 3, ["SQL", "Python"]),
        offer("Python SQL Engineer", "Delta", 4, ["Python", "SQL"]))
    db_state.update_offer(USER, rejected, status="rejected")
    db_state.update_offer(USER, applied, status="applied")

    result = [o["uid"] for o in top_offers.pick(CFG, USER, 10)]

    expected = [best, good]
    assert result == expected


def test_top_offers_list_is_cut_to_the_chosen_count(seed, fake):
    best, _other = seed(offer("SQL Python Developer", "Alfa", 1, ["SQL", "Python", "Power BI"]),
                        offer("SQL Developer", "Beta", 2, ["SQL", "Java", "C#", "Go"]))

    result = [o["uid"] for o in top_offers.pick(CFG, USER, 1)]

    expected = [best]
    assert result == expected


def test_top_offers_e_mail_goes_from_and_to_the_gmail_address(seed, fake):
    seed(offer("SQL Python Developer", "Alfa", 1, ["SQL", "Python"]))

    top_offers.send_now(GoogleApi(USER, fake), CFG, 10, "http://panel")

    msg = _sent(fake)[0]
    result = (msg["From"], msg["To"], msg["Subject"], "https://p/1" in msg.get_payload())
    expected = (ME, ME, "Job offers: your top 1 matches", True)
    assert result == expected


def test_after_a_fetch_the_same_top_list_is_not_sent_twice(seed, fake):
    seed(offer("SQL Python Developer", "Alfa", 1, ["SQL", "Python"]))
    api = GoogleApi(USER, fake)

    first = top_offers.after_fetch(api, CFG, 10, "http://panel", lambda _l: None)
    second = top_offers.after_fetch(api, CFG, 10, "http://panel", lambda _l: None)

    result = (first["sent"], second["sent"], len(_sent(fake)))
    expected = (1, 0, 1)
    assert result == expected


def test_top_offers_need_a_cv_profile(fake):
    with pytest.raises(GoogleError) as error:
        top_offers.send_now(GoogleApi(USER, fake), {"cv_profiles": []}, 10, "http://panel")

    result = str(error.value)
    expected = top_offers.NO_PROFILES
    assert result == expected


def test_send_now_endpoint_reports_a_missing_connection(client):
    response = client.post("/api/google/top-offers")

    result = (response.status_code, response.get_json()["error"])
    expected = (400, "Google is not connected – connect it in Settings")
    assert result == expected


@pytest.mark.parametrize("company, expected", [
    ("Acme Software Sp. z o.o.", "acme software"),
    ("ING Bank Śląski S.A.", "ing bank śląski"),
    ("The Group Ltd", ""),
])
def test_company_name_loses_its_legal_form(company, expected):
    result = invite_scan.company_key(company)

    assert result == expected


def test_e_mail_matches_the_company_by_name_or_sender_domain():
    offers = [{"uid": "a", "company": "Acme"}, {"uid": "b", "company": "Acme Cloud"}, {"uid": "c", "company": "ING"}]

    result = [(o or {}).get("uid") for o in (
        invite_scan.match_offer(offers, "hr@acme.pl", "Hello"),
        invite_scan.match_offer(offers, "x@y.pl", "Rozmowa w Acme Cloud"),
        invite_scan.match_offer(offers, "x@y.pl", "meeting tomorrow"))]

    expected = ["a", "b", None]
    assert result == expected


def _gmail_with(*messages: dict) -> FakeGoogle:
    routes = {("GET", f"/messages/{m['id']}"): (200, m) for m in messages}
    return FakeGoogle({**routes, ("GET", "/messages"): (200, {"messages": [{"id": m["id"]} for m in messages]})})


def test_invitation_from_an_applied_company_becomes_a_suggestion(seed):
    uid, = seed(offer("Data Analyst", "Acme Sp. z o.o.", 1))
    db_state.update_offer(USER, uid, status="applied")
    connect(USER)
    fake = _gmail_with(gmail_message("m1", "Anna <anna@acme.pl>", "Zaproszenie na rozmowę",
                                     "Zapraszamy na rozmowę w czwartek o 14:30.", RECEIVED_MS),
                       gmail_message("m2", "news@shop.pl", "Rozmowa o promocjach", "Rabat 22.12", RECEIVED_MS))

    stats = invite_scan.scan(GoogleApi(USER, fake), 14, "Europe/Warsaw", lambda _l: None)

    found = db_suggestions.pending(USER)
    result = (stats, [(s["uid"], s["interview_at"], s["subject"]) for s in found])
    expected = ({"messages": 2, "suggested": 1}, [(uid, "2026-12-24T14:30", "Zaproszenie na rozmowę")])
    assert result == expected


def test_attached_invite_wins_over_the_text_and_is_suggested_once(seed):
    uid, = seed(offer("Data Analyst", "Acme", 1))
    db_state.update_offer(USER, uid, status="applied")
    connect(USER)
    invite = {"mimeType": "text/calendar", "body": {"data": b64("BEGIN:VEVENT\r\nDTSTART:20261228T090000Z\r\n")}}
    fake = _gmail_with(gmail_message("m1", "hr@acme.pl", "Interview", "Talk on 30.12 at 10:00", RECEIVED_MS, [invite]))
    api = GoogleApi(USER, fake)

    invite_scan.scan(api, 14, "Europe/Warsaw", lambda _l: None)
    again = invite_scan.scan(api, 14, "Europe/Warsaw", lambda _l: None)

    result = ([s["interview_at"] for s in db_suggestions.pending(USER)], again["suggested"])
    expected = (["2026-12-28T10:00"], 0)
    assert result == expected


def test_nothing_is_read_when_no_offer_was_applied_to(fake):
    stats = invite_scan.scan(GoogleApi(USER, fake), 14, "Europe/Warsaw", lambda _l: None)

    result = (stats, fake.calls)
    expected = ({"messages": 0, "suggested": 0}, [])
    assert result == expected


def test_gmail_search_reads_only_recent_invitations_not_sent_mail():
    query = invite_scan.query(14)

    result = [part for part in ("newer_than:14d", "-from:me", "rozmowę", "filename:ics") if part not in query]
    expected = []
    assert result == expected
