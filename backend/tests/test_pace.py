"""Pace of the job search (scraper/insights/pace.py): buckets per day / week / month, today's goal capped by supply."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from conftest import USER

import pytest

from scraper.storage import db, db_state
from scraper.insights import pace
from scraper.settings import settings_store
from scraper.parsing.models import Offer


def utc(day: date, hour: int = 12) -> str:
    """The stored (UTC) timestamp of local `day` at `hour`."""
    local = datetime(day.year, day.month, day.day, hour).astimezone()
    return local.astimezone(timezone.utc).isoformat(timespec="seconds")


def found_on(uid: str, day: date) -> None:
    with db.connect() as con:
        con.execute("UPDATE offers SET first_seen=? WHERE uid=?", (utc(day), uid))


def events_on(day: date) -> None:
    with db.connect() as con:
        con.execute("UPDATE offer_events SET at=?", (utc(day),))
        con.execute("UPDATE offer_state SET starred_at=? WHERE starred_at IS NOT NULL", (utc(day),))


@pytest.mark.parametrize("period, expected", [
    ("day", [date(2026, 12, 10), date(2026, 12, 11), date(2026, 12, 12)]),
    ("week", [date(2026, 11, 23), date(2026, 11, 30), date(2026, 12, 7)]),
    ("month", [date(2026, 10, 1), date(2026, 11, 1), date(2026, 12, 1)]),
])
def test_bucket_starts_end_with_the_current_bucket(period, expected):
    result = pace.bucket_starts(date(2026, 12, 12), period, 3)

    assert result == expected


@pytest.mark.parametrize("cfg, expected", [({}, 10), ({"daily_goal": 4}, 4), ({"daily_goal": 0}, 1),
                                           ({"daily_goal": 999}, 200), ({"daily_goal": "x"}, 10)])
def test_goal_comes_from_the_settings_within_limits(cfg, expected):
    result = pace.goal_of(cfg)

    assert result == expected


def test_report_counts_new_offers_and_actions_per_day(seed):
    today = date.today()
    yesterday = today - timedelta(days=1)
    a, b, c, old = seed(Offer("pracuj", "A", "https://p/a", company="A", remote=True),
                        Offer("pracuj", "B", "https://p/b", company="B"),
                        Offer("pracuj", "C", "https://p/c", company="C"),
                        Offer("pracuj", "Old", "https://p/o", company="O"))
    found_on(old, yesterday)
    db_state.update_offer(USER, a, status="interesting", starred=1)
    db_state.update_offer(USER, b, status="applied")
    db_state.update_offer(USER, c, status="rejected")

    result = pace.report(USER, {"daily_goal": 10}, "day", 2, today)
    expected = {
        "period": "day",
        "buckets": [{"start": yesterday.isoformat(), "new": 1, "remote": 0, "interesting": 0, "starred": 0, "applied": 0},
                    {"start": today.isoformat(), "new": 2, "remote": 1, "interesting": 1, "starred": 1, "applied": 1}],
        "today": {"goal": 10, "new": 2, "target": 2, "applied": 1, "left": 1},
        "backlog": {"interesting": 1, "starred": 1},
    }
    assert result == expected


def test_goal_is_the_setting_when_enough_offers_came_in(seed):
    seed(*[Offer("pracuj", f"T{i}", f"https://p/{i}", company=f"C{i}") for i in range(5)])

    result = pace.report(USER, {"daily_goal": 3}, "day", 1)["today"]
    expected = {"goal": 3, "new": 5, "target": 3, "applied": 0, "left": 3}
    assert result == expected


def test_activity_before_the_buckets_is_left_out(seed):
    uid, = seed(Offer("pracuj", "A", "https://p/a", company="A"))
    db_state.update_offer(USER, uid, status="applied")
    long_ago = date.today() - timedelta(days=40)
    found_on(uid, long_ago)
    events_on(long_ago)

    result = pace.report(USER, {}, "week", 2)["buckets"]
    expected = [0, 0]
    assert [b["new"] + b["applied"] for b in result] == expected


def test_star_time_is_kept_and_cleared_by_the_trigger(seed):
    uid, = seed(Offer("pracuj", "A", "https://p/a", company="A"))
    db_state.update_offer(USER, uid, starred=1)
    with db.connect() as con:
        starred = con.execute("SELECT starred_at FROM offer_state WHERE uid=?", (uid,)).fetchone()[0]
    db_state.update_offer(USER, uid, starred=0)
    with db.connect() as con:
        cleared = con.execute("SELECT starred_at FROM offer_state WHERE uid=?", (uid,)).fetchone()[0]

    result = (starred is not None, cleared)
    expected = (True, None)
    assert result == expected


def test_api_reports_the_pace_of_the_logged_in_account_with_the_saved_goal(client, seed):
    seed(Offer("pracuj", "A", "https://p/a", company="A"))
    client.put("/api/config", json={"daily_goal": 7})

    response = client.get("/api/applications/pace?period=week&count=3").get_json()

    result = (response["period"], len(response["buckets"]), response["today"]["goal"],
              settings_store.load(USER)["daily_goal"])
    expected = ("week", 3, 7, 7)
    assert result == expected


def test_api_refuses_an_unknown_period(client):
    result = client.get("/api/applications/pace?period=year").status_code
    expected = 400
    assert result == expected
