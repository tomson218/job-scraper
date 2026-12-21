"""Interview dates in e-mails: free text in Polish and English, and calendar invites (.ics)."""
from __future__ import annotations

from datetime import datetime

import pytest

from scraper.google import invite_dates, invite_ics

#: Monday 21 December 2026, 9:00 – when the e-mail came
RECEIVED = datetime(2026, 12, 21, 9, 0)


@pytest.mark.parametrize("text, expected", [
    ("Zapraszamy na rozmowę 22.12 o 14:30.", "2026-12-22T14:30"),
    ("Spotkanie 23.12.2026 o godz. 10", "2026-12-23T10:00"),
    ("rozmowa w czwartek o 14.30", "2026-12-24T14:30"),
    ("Czy pasuje Pani 5 stycznia, godz. 9:15?", "2027-01-05T09:15"),
    ("Can we talk on January 7th at 2 pm?", "2027-01-07T14:00"),
    ("Interview: 2026-12-28 11:00 (Teams)", "2026-12-28T11:00"),
    ("Zapraszamy jutro o 16", "2026-12-22T16:00"),
    ("next Monday at 10:30", "2026-12-28T10:30"),
])
def test_date_and_time_are_found_in_the_text(text, expected):
    result = invite_dates.find(text, RECEIVED)

    assert result == expected


def test_a_date_without_a_time_gives_only_the_day():
    result = invite_dates.find("Zapraszamy na rozmowę 30 grudnia.", RECEIVED)

    expected = "2026-12-30"
    assert result == expected


def test_no_date_gives_an_empty_text():
    result = invite_dates.find("Dziękujemy za aplikację, odezwiemy się wkrótce.", RECEIVED)

    expected = ""
    assert result == expected


def test_a_time_is_never_read_as_a_date():
    result = invite_dates.find("Rozmowa o 10.12 w piątek", RECEIVED)

    expected = "2026-12-25T10:12"
    assert result == expected


def test_an_impossible_date_is_skipped_for_the_next_one():
    result = invite_dates.find("ref. 31.02, spotkanie 29.12 o 9:00", RECEIVED)

    expected = "2026-12-29T09:00"
    assert result == expected


def test_a_day_that_already_passed_this_year_means_next_year():
    result = invite_dates.find("rozmowa 10.01 o 12:00", RECEIVED)

    expected = "2027-01-10T12:00"
    assert result == expected


INVITE = ("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Rozmowa\r\n{start}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n")


@pytest.mark.parametrize("start, expected", [
    ("DTSTART:20261222T130000Z", "2026-12-22T14:00"),                      # UTC → Warsaw (winter: +1)
    ("DTSTART;TZID=Europe/London:20261222T130000", "2026-12-22T14:00"),
    ("DTSTART;TZID=Europe/Warsaw:20261222T130000", "2026-12-22T13:00"),
    ("DTSTART:20261222T130000", "2026-12-22T13:00"),                       # floating: as written
    ("DTSTART;VALUE=DATE:20261222", "2026-12-22"),
    ("DTSTART;TZID=Nowhere/City:20261222T130000", "2026-12-22T13:00"),     # unknown zone: as written
])
def test_invite_start_is_in_the_users_time_zone(start, expected):
    result = invite_ics.start(INVITE.format(start=start), "Europe/Warsaw")

    assert result == expected


def test_folded_invite_lines_are_joined():
    folded = INVITE.format(start="DTSTART;TZID=Europe/Warsaw:2026\r\n 1222T130000")

    result = invite_ics.start(folded, "Europe/Warsaw")

    expected = "2026-12-22T13:00"
    assert result == expected


def test_invite_without_a_start_gives_an_empty_text():
    result = invite_ics.start("BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n", "Europe/Warsaw")

    expected = ""
    assert result == expected
