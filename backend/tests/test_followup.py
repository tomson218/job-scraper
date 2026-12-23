"""Follow-up of applications, the interview, the employer link."""
from __future__ import annotations

from conftest import USER

import json
import pytest

from scraper.storage import db, db_checks, db_state
from scraper.parsing import models
from scraper.jobs.alive import find_employer_url


def O(title, url, **kw):  # noqa: N802 – short offer constructor for tests
    return models.Offer(kw.pop("source", "pracuj"), title, f"https://p/{url}", **kw)


def row(uid):
    return db.get_offer(USER, uid)


@pytest.fixture
def overdue(seed):
    """An offer applied for long ago, waiting for a follow-up."""
    uid, = seed(O("Analityk", 1))
    db_state.update_offer(USER, uid, status="applied")
    with db.connect() as con:
        con.execute("UPDATE offer_state SET status_changed='2026-01-01T00:00:00+00:00' WHERE user_id=? AND uid=?",
                    (USER, uid))
    return uid


def test_followup_is_due_for_old_application(client, overdue):
    page = client.get("/api/offers?status=applied").get_json()

    result = (
        page["offers"][0]["followup_due"] >= 14,
        client.get("/api/offers?status=applied&followup=1").get_json()["total"],
        client.get("/api/meta").get_json()["stats"]["followup"],
    )
    expected = (True, 1, 1)
    assert result == expected


def test_followup_reminded_resets_counter(client, overdue):
    ok = client.post(f"/api/offers/{overdue}/followup", json={"action": "reminded"}).get_json()["ok"]

    o = client.get("/api/offers?status=applied").get_json()["offers"][0]
    result = (
        ok,
        o["followup_due"],
        "reminder sent" in o["note"],
        client.get("/api/offers?status=applied&followup=1").get_json()["total"],
    )
    expected = (True, None, True, 0)
    assert result == expected


def test_followup_interview_then_declined(client, overdue):
    client.post(f"/api/offers/{overdue}/followup", json={"action": "interview"})
    after_interview = row(overdue)["status"]

    client.post(f"/api/offers/{overdue}/followup", json={"action": "declined"})

    result = (after_interview, row(overdue)["status"], "declined" in row(overdue)["note"])
    expected = ("interview", "rejected", True)
    assert result == expected


def test_followup_validation(client, overdue):
    result = (
        client.post(f"/api/offers/{overdue}/followup", json={"action": "x"}).status_code,
        client.post("/api/offers/nope/followup", json={"action": "reminded"}).status_code,
    )
    expected = (400, 404)
    assert result == expected


def test_company_url_patch_and_alive(client, seed):
    uid, = seed(O("Analityk", 1))

    unsafe = client.patch(f"/api/offers/{uid}", json={"company_url": "javascript:alert(1)"}).status_code
    db_checks.save_alive(uid, "ok", company_url="https://kariera.firma.pl/1")
    from_alive = row(uid)["company_url"]
    manual_ok = client.patch(f"/api/offers/{uid}", json={"company_url": "https://firma.pl/x"}).get_json()["ok"]
    db_checks.save_alive(uid, "ok", company_url="https://inny.pl/2")  # a link entered by hand is not overwritten

    result = (unsafe, from_alive, manual_ok, row(uid)["company_url"])
    expected = (400, "https://kariera.firma.pl/1", True, "https://firma.pl/x")
    assert result == expected


@pytest.mark.parametrize("html, page, expected", [
    ('<a href="https://www.pracuj.pl/inne">Aplikuj na stronie pracodawcy</a>'
     '<a href="https://facebook.com/firma">Aplikuj na stronie firmy</a>'
     '<a href="https://kariera.firma.pl/oferta/1">Aplikuj na stronie pracodawcy</a>',
     "https://www.pracuj.pl/praca/x,oferta,1", "https://kariera.firma.pl/oferta/1"),
    (json.dumps({"applyUrl": "https://jobs.acme.com/apply/9"}), "https://justjoin.it/x",
     "https://jobs.acme.com/apply/9"),
    ('<a href="https://firma.pl">O firmie</a>', "https://www.pracuj.pl/praca/x,oferta,1", ""),
])
def test_find_employer_url(html, page, expected):
    result = find_employer_url(html, page)

    assert result == expected
