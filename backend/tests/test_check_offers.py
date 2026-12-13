"""Checking whether starred / interesting offers are still online."""
from __future__ import annotations

from conftest import USER

from scraper.jobs import check_offers
from scraper.storage import db
from scraper.parsing.models import Offer


def offer(n: int) -> Offer:
    return Offer(source="olx", title=f"Data Analyst {n}", company=f"Firm {n}", url=f"https://example.com/{n}")


def fake_check(states: dict):
    """Stands in for the online check: saves the given state for every uid it is asked about."""
    asked: list[str] = []

    def run_check(uids: list[str]) -> dict:
        asked.extend(uids)
        for uid in uids:
            if states.get(uid) != "crash":  # "crash": the check leaves the old result untouched
                db.save_alive(uid, states.get(uid, "ok"), "HTTP 404" if states.get(uid) == "dead" else "")
        return {}

    run_check.asked = asked
    return run_check


def test_each_group_checks_only_its_own_offers_and_skips_rejected_ones(seed):
    star, interesting, plain, starred_rejected = seed(*(offer(n) for n in range(4)))
    db.update_offer(USER, star, starred=1)
    db.update_offer(USER, interesting, status="interesting")
    db.update_offer(USER, starred_rejected, starred=1, status="rejected")
    run_starred, run_interesting = fake_check({}), fake_check({})

    check_offers.check("starred", run_starred)
    check_offers.check("interesting", run_interesting)

    result = (run_starred.asked, run_interesting.asked)
    expected = ([star], [interesting])
    assert result == expected


def test_report_lists_gone_offers_first_with_the_reason(seed):
    fine, gone, unclear = seed(*(offer(n) for n in range(3)))
    for uid in (fine, gone, unclear):
        db.update_offer(USER, uid, starred=1)

    text = check_offers.check("starred", fake_check({gone: "dead", unclear: "unknown"}))

    result = [line for line in text.splitlines() if line.strip()]
    expected = [
        "Result – starred (favourite) offers: 3 checked, 1 online, 1 gone, 1 could not be checked.",
        "  [GONE] Data Analyst 1 – Firm 1 (HTTP 404)",
        "      https://example.com/1",
        "  [could not check] Data Analyst 2 – Firm 2",
        "      https://example.com/2",
    ]
    assert result == expected


def test_nothing_to_check_says_so_and_does_not_start_the_check(seed):
    seed(offer(1))
    run_check = fake_check({})

    result = [check_offers.check("interesting", run_check).strip(), run_check.asked]

    expected = ["You have no interesting offers.", []]
    assert result == expected


def test_an_old_result_is_not_trusted_when_the_check_crashed(seed):
    crashed, = seed(offer(1))
    db.update_offer(USER, crashed, starred=1)
    db.save_alive(crashed, "ok")
    with db.connect() as con:
        con.execute("UPDATE offers SET alive_checked='2020-01-01T00:00:00+00:00' WHERE uid=?", (crashed,))

    text = check_offers.check("starred", fake_check({crashed: "crash"}))

    result = [line for line in text.splitlines() if line.strip()][:2]
    expected = [
        "Result – starred (favourite) offers: 1 checked, 0 online, 0 gone, 1 could not be checked.",
        "  [not checked] Data Analyst 1 – Firm 1",
    ]
    assert result == expected
