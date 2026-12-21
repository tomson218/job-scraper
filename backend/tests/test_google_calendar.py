"""Google Calendar for interviews, interview suggestions in the panel, Google settings, the database, after a fetch."""
from __future__ import annotations

import sqlite3
from contextlib import closing

import pytest
from conftest import USER
from google_fake import FakeGoogle, connect

from scraper.google import api_client, calendar, google_jobs, google_settings
from scraper.google.api_client import GoogleApi
from scraper.jobs import notify
from scraper.jobs.runner import Runner
from scraper.parsing.models import Offer
from scraper.settings import settings_store
from scraper.storage import db, db_state, db_suggestions
from scraper.storage.db_migrate_google import migrate_v17

CALENDAR_ON = {"google": {"calendar": True, "time_zone": "Europe/Warsaw"}}


def offer() -> Offer:
    return Offer("pracuj", "Data Analyst", "https://p/1", company="Acme", location="Kraków")


@pytest.fixture
def fake(monkeypatch):
    """Google Calendar where the event does not exist yet; every GoogleApi in the app uses this fake."""
    connect(USER)
    google = FakeGoogle({("PUT", "/events/"): (404, {}), ("POST", "/events"): (200, {}),
                         ("DELETE", "/events/"): (204, {})})
    monkeypatch.setattr(api_client.oauth, "new_session", lambda: google)
    return google


def test_event_is_at_the_typed_time_in_the_users_zone_with_reminders():
    o = {"uid": "u1", "title": "Data Analyst", "company": "Acme", "url": "https://p/1"}

    body = calendar.event_body(o, calendar.ics.parse("2026-12-22T14:30"), "Europe/Warsaw")

    result = (body["summary"], body["start"], body["end"]["dateTime"], body["reminders"]["overrides"][1])
    expected = ("Interview: Data Analyst – Acme", {"dateTime": "2026-12-22T14:30:00", "timeZone": "Europe/Warsaw"},
                "2026-12-22T15:30:00", {"method": "popup", "minutes": 60})
    assert result == expected


def test_event_id_is_stable_and_allowed_by_google():
    eid = calendar.event_id(USER, "9640ebed9d3e5a86")

    result = (eid == calendar.event_id(USER, "9640ebed9d3e5a86"), set(eid) <= set("0123456789abcdefghijklmnopqrstuv"))
    expected = (True, True)
    assert result == expected


def test_saving_an_interview_date_creates_the_calendar_event(client, seed, fake):
    settings_store.save(USER, {**settings_store.load(USER), **CALENDAR_ON})
    uid, = seed(offer())

    response = client.patch(f"/api/offers/{uid}", json={"interview_at": "2026-12-22T14:30"}).get_json()

    result = (response, [m for m, _url, _kw in fake.calls])
    expected = ({"ok": True, "calendar": "created"}, ["PUT", "POST"])
    assert result == expected


def test_moving_the_date_updates_and_clearing_it_removes_the_event(seed, fake):
    uid, = seed(offer())
    fake.routes[("PUT", "/events/")] = (200, {})

    db_state.update_offer(USER, uid, interview_at="2026-12-23T10:00")
    moved = google_jobs.sync_interview(CALENDAR_ON, USER, uid)
    db_state.update_offer(USER, uid, interview_at=None)
    cleared = google_jobs.sync_interview(CALENDAR_ON, USER, uid)

    result = (moved, cleared, fake.urls("DELETE"))
    expected = ({"calendar": "updated"}, {"calendar": "removed"}, [f"{calendar.EVENTS}/{calendar.event_id(USER, uid)}"])
    assert result == expected


def test_calendar_off_or_not_connected_changes_nothing_at_google(client, seed, fake):
    uid, = seed(offer())

    response = client.patch(f"/api/offers/{uid}", json={"interview_at": "2026-12-22T14:30"}).get_json()

    result = (response, fake.calls)
    expected = ({"ok": True}, [])
    assert result == expected


def test_calendar_failure_keeps_the_date_and_says_why(client, seed, fake):
    settings_store.save(USER, {**settings_store.load(USER), **CALENDAR_ON})
    fake.routes[("PUT", "/events/")] = (403, {"error": {"message": "Calendar API has not been used"}})
    uid, = seed(offer())

    response = client.patch(f"/api/offers/{uid}", json={"interview_at": "2026-12-22T14:30"}).get_json()

    result = (response, db.get_offer(USER, uid)["interview_at"])
    expected = ({"ok": True, "calendar_error": "Google Calendar: Google refused the request: Calendar API has not been used"},
                "2026-12-22T14:30")
    assert result == expected


def _suggest(uid: str, interview_at: str = "2026-12-24T14:30") -> int:
    db_suggestions.add(USER, {"message_id": "m1", "uid": uid, "interview_at": interview_at, "subject": "Rozmowa",
                              "sender": "hr@acme.pl", "snippet": "Zapraszamy", "received_at": "2026-12-21T09:00:00"})
    return db_suggestions.pending(USER)[0]["id"]


def test_suggestions_are_listed_with_the_offer(client, seed):
    uid, = seed(offer())
    sid = _suggest(uid)

    result = client.get("/api/google/interviews").get_json()["suggestions"][0]

    expected = {"id": sid, "uid": uid, "interview_at": "2026-12-24T14:30", "subject": "Rozmowa", "sender": "hr@acme.pl",
                "snippet": "Zapraszamy", "received_at": "2026-12-21T09:00:00", "title": "Data Analyst", "company": "Acme"}
    assert result == expected


def test_accepting_sets_the_date_and_status_and_adds_the_event(client, seed, fake):
    settings_store.save(USER, {**settings_store.load(USER), **CALENDAR_ON})
    uid, = seed(offer())
    sid = _suggest(uid, "2026-12-24")

    response = client.post(f"/api/google/interviews/{sid}/accept", json={"interview_at": "2026-12-24T09:00"})

    saved = db.get_offer(USER, uid)
    result = (response.get_json(), saved["interview_at"], saved["status"], db_suggestions.pending(USER))
    expected = ({"ok": True, "calendar": "created"}, "2026-12-24T09:00", "interview", [])
    assert result == expected


def test_accepting_needs_a_full_date_and_a_waiting_suggestion(client, seed):
    uid, = seed(offer())
    sid = _suggest(uid)

    result = [client.post(f"/api/google/interviews/{target}/accept", json=body).status_code
              for target, body in ((sid, {"interview_at": "2026-12-24"}), (sid + 100, {"interview_at": "2026-12-24T09:00"}))]

    expected = [400, 404]
    assert result == expected


def test_dismissed_suggestion_is_gone_and_never_comes_back(client, seed):
    uid, = seed(offer())
    sid = _suggest(uid)

    client.post(f"/api/google/interviews/{sid}/dismiss")
    added_again = db_suggestions.add(USER, {"message_id": "m1", "uid": uid})

    result = (db_suggestions.pending(USER), added_again)
    expected = ([], False)
    assert result == expected


def test_google_settings_are_checked_and_saved(client):
    client.put("/api/config", json={"google": {"top_offers": True, "top_count": 500, "time_zone": "Mars/Base"}})

    result = client.get("/api/config").get_json()["google"]

    expected = {**google_settings.DEFAULTS, "top_offers": True, "top_count": google_settings.MAX_TOP}
    assert result == expected


def test_after_a_fetch_nothing_happens_for_an_account_without_google():
    result = google_jobs.after_fetch({"google": {"top_offers": True, "scan_inbox": True}}, USER, lambda _l: None)

    expected = {}
    assert result == expected


def test_after_a_fetch_one_failing_step_does_not_stop_the_other(fake):
    logged: list[str] = []
    cfg = {"google": {"top_offers": True, "scan_inbox": True}, "cv_profiles": []}

    result = google_jobs.after_fetch(cfg, USER, logged.append, GoogleApi(USER, fake))

    expected = {"top_offers": {"error": "add a CV profile first – offers are ranked by how well they match your CV"},
                "scan": {"messages": 0, "suggested": 0}}
    assert result == expected


def test_runner_runs_google_after_the_e_mail_notification(monkeypatch):
    calls: list[str] = []
    monkeypatch.setattr(notify, "run", lambda *_args: calls.append("notify") or {"sent": 0})
    monkeypatch.setattr(google_jobs, "after_fetch", lambda *_args: calls.append("google") or {})
    monkeypatch.setattr("scraper.jobs.runner.ALL", [])

    Runner().run(check_alive=False)

    result = calls
    expected = ["notify", "google"]
    assert result == expected


def test_migration_17_adds_the_suggestion_index(tmp_path):
    with closing(sqlite3.connect(tmp_path / "v16.db")) as con:
        con.execute("CREATE TABLE interview_suggestions (user_id INTEGER, state TEXT)")

        migrate_v17(con)

        result = [r[1] for r in con.execute("PRAGMA index_list(interview_suggestions)")]
    expected = ["ix_interview_suggestions_user"]
    assert result == expected
