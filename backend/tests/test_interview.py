"""Interview date on an offer and its .ics file."""
from __future__ import annotations

from conftest import USER

from scraper.storage import db, db_state
from scraper.offers import ics
from scraper.parsing.models import Offer


def offer(title: str = "Data Analyst") -> Offer:
    return Offer(source="olx", title=title, company="ACME, Ltd; Kraków", url="https://example.com/1")


def unfolded(text: str) -> list[str]:
    return text.replace("\r\n ", "").split("\r\n")


def test_interview_date_is_saved_listed_and_cleared(client, seed):
    uid, = seed(offer())

    client.patch(f"/api/offers/{uid}", json={"interview_at": "2026-12-10T14:30", "status": "interview"})
    saved = client.get("/api/offers?status=interview").get_json()["offers"][0]["interview_at"]
    client.patch(f"/api/offers/{uid}", json={"interview_at": None})

    result = (saved, db.get_offer(USER, uid)["interview_at"])
    expected = ("2026-12-10T14:30", None)
    assert result == expected


def test_wrong_date_is_rejected(client, seed):
    uid, = seed(offer())

    responses = [client.patch(f"/api/offers/{uid}", json={"interview_at": value}).status_code
                 for value in ("tomorrow", "2026-02-30T10:00", 5)]

    result = responses
    expected = [400, 400, 400]
    assert result == expected


def test_calendar_file_has_the_time_the_title_and_two_reminders(client, seed):
    uid, = seed(offer())
    db_state.update_offer(USER, uid, interview_at="2026-12-10T14:30")

    response = client.get(f"/api/offers/{uid}/interview.ics")
    lines = unfolded(response.get_data(as_text=True))

    result = {
        "type": response.mimetype,
        "times": [line for line in lines if line.startswith(("DTSTART", "DTEND"))],
        "summary": [line for line in lines if line.startswith("SUMMARY")],
        "alarms": lines.count("BEGIN:VALARM"),
    }
    expected = {
        "type": "text/calendar",
        "times": ["DTSTART:20261210T143000", "DTEND:20261210T153000"],
        "summary": ["SUMMARY:Interview: Data Analyst – ACME\\, Ltd\\; Kraków"],
        "alarms": 2,
    }
    assert result == expected


def test_long_lines_are_folded_to_75_bytes(client, seed):
    uid, = seed(offer("Starszy specjalista do spraw żółtej łąki " * 5))
    db_state.update_offer(USER, uid, interview_at="2026-12-10T14:30")

    text = client.get(f"/api/offers/{uid}/interview.ics").get_data(as_text=True)

    result = max(len(line.encode("utf-8")) for line in text.split("\r\n")) <= ics.MAX_LINE_BYTES
    expected = True
    assert result == expected


def test_no_calendar_file_without_a_date(client, seed):
    uid, = seed(offer())

    result = [client.get(f"/api/offers/{path}/interview.ics").status_code for path in (uid, "missing")]

    expected = [404, 404]
    assert result == expected
