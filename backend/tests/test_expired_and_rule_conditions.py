"""Expired offers (status, Remote tab, counters, migration v14) and the rule conditions added with them:
English level, working time and "remote from abroad only"."""
from __future__ import annotations

import json

import pytest

from conftest import USER

from scraper.parsing.models import Offer
from scraper.rules import rules
from scraper.rules.rules_config import normalize_rules
from scraper.rules.rules_match import matches
from scraper.storage import db, db_checks, db_read


def remote_offer(n: int, location: str = "Zdalnie") -> Offer:
    return Offer(source="olx", title=f"Data Analyst {n}", company=f"Firm {n}", url=f"https://example.com/{n}",
                 location=location, remote=True)


def rule(**when) -> dict:
    return normalize_rules([{"id": "r", "when": when, "action": {"status": "rejected"}}])[0]


# ----------------------------------------------------------------- expired offers

def test_the_remote_tab_leaves_out_expired_offers(seed):
    online, gone = seed(remote_offer(1), remote_offer(2))
    db_checks.save_alive(gone, "dead", "HTTP 404")

    offers, total = db_read.query_offers(USER, status="remote")

    result = ([o["uid"] for o in offers], total)
    expected = ([online], 1)
    assert result == expected


def test_the_expired_tab_lists_only_expired_offers(seed):
    _online, gone = seed(remote_offer(1), remote_offer(2))
    db_checks.save_alive(gone, "dead", "HTTP 404")

    offers, _ = db_read.query_offers(USER, status="expired")

    result = [(o["uid"], o["status"]) for o in offers]
    expected = [(gone, "expired")]
    assert result == expected


def test_hide_expired_does_not_empty_the_expired_tab(seed):
    _online, gone = seed(remote_offer(1), remote_offer(2))
    db_checks.save_alive(gone, "dead", "HTTP 404")

    offers, _ = db_read.query_offers(USER, status="expired", hide_dead=True)

    result = [o["uid"] for o in offers]
    expected = [gone]
    assert result == expected


def test_hide_expired_still_hides_them_on_the_other_tabs(seed):
    online, gone = seed(remote_offer(1), remote_offer(2))
    db_checks.save_alive(gone, "dead", "HTTP 404")

    offers, _ = db_read.query_offers(USER, status="all", hide_dead=True)

    result = [o["uid"] for o in offers]
    expected = [online]
    assert result == expected


def test_expired_offers_are_counted_apart_from_the_active_ones(seed):
    _online, gone = seed(remote_offer(1), remote_offer(2))
    db_checks.save_alive(gone, "dead", "HTTP 404")

    stats = db_read.stats(USER)

    result = (stats["by_status"].get("expired"), stats["remote"])
    expected = (1, 1)
    assert result == expected


def test_rules_never_change_an_expired_offer(seed):
    uid, = seed(remote_offer(1, "Zdalnie, Lisbon"))
    db_checks.save_alive(uid, "dead", "HTTP 404")
    cfg = {"rules": [{"id": "abroad_remote", "when": {"abroad_remote": True}, "action": {"status": "rejected"}}]}

    changes, _candidates = rules.plan(cfg, USER)

    result = changes
    expected = []
    assert result == expected


# ----------------------------------------------------------------- rule conditions

@pytest.mark.parametrize("english, levels, expected", [
    ("b", ["b"], True),
    ("c", ["a", "b"], False),
    ("", ["none"], True),       # the offer does not state it
    (None, ["none"], True),     # its page was not read yet
    ("b", [], True),            # no condition
])
def test_english_condition(english, levels, expected):
    result = matches({"english": english}, rule(english=levels), {})
    assert result == expected


@pytest.mark.parametrize("employment, wanted, expected", [
    (",full,", ["full"], True),
    (",full,part,", ["part"], True),
    (",full,", ["part", "temp"], False),
    ("", ["none"], True),
    ("", ["full"], False),
])
def test_working_time_condition(employment, wanted, expected):
    result = matches({"employment": employment}, rule(employment=wanted), {})
    assert result == expected


@pytest.mark.parametrize("offer, expected", [
    ({"remote": 1, "abroad": 1}, True),    # "Remote, Lisbon"
    ({"remote": 1, "abroad": 0}, False),   # remote from Poland
    ({"remote": 0, "abroad": 1}, False),   # on site abroad – not a remote offer
])
def test_remote_from_abroad_only_condition(offer, expected):
    result = matches(offer, rule(abroad_remote=True), {})
    assert result == expected


def test_the_default_rules_reject_remote_offers_from_abroad(seed):
    abroad, poland = seed(remote_offer(1, "Zdalnie, Lisbon"), remote_offer(2))

    rules.apply({"rules": db_default_rules()}, USER)

    result = (db.get_offer(USER, abroad)["status"], db.get_offer(USER, poland)["status"])
    expected = ("rejected", "new")
    assert result == expected


def db_default_rules() -> list[dict]:
    from scraper.settings import config
    return [r for r in config.default_config()["rules"] if r["id"] == "abroad_remote"]


# ----------------------------------------------------------------- migration v14

def test_migration_v14_adds_the_abroad_rule_once_and_fills_the_end_date(seed):
    uid, = seed(remote_offer(1))
    stored = {"rules": [{"id": "mine", "when": {}, "action": {"starred": 1}}]}
    with db.connect() as con:
        con.execute("INSERT OR REPLACE INTO user_settings(user_id, settings, updated_at) VALUES (?,?,?)",
                    (USER, json.dumps(stored), db.now()))
        con.execute("UPDATE offers SET alive='dead', alive_checked='2026-11-30T08:00:00+00:00', expired_at=NULL")
        con.execute("UPDATE meta SET value='13' WHERE key='schema_version'")

    db.init()
    db.init()  # a second start changes nothing

    with db.connect() as con:
        settings = json.loads(con.execute("SELECT settings FROM user_settings WHERE user_id=?", (USER,)).fetchone()[0])
    result = ([r["id"] for r in settings["rules"]], db.get_offer(USER, uid)["expired_at"])
    expected = (["abroad_remote", "mine"], "2026-11-30T08:00:00+00:00")
    assert result == expected
