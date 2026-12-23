"""Account roles: the first account is the admin, only admins change the shared offers and the roles."""
from __future__ import annotations

import pytest

from conftest import PLAIN_EMAIL, TEST_EMAIL, USER
from scraper.accounts import users
from scraper.jobs.runner import RUNNER
from scraper.parsing.models import Offer
from scraper.storage import db, db_schema, db_state


@pytest.fixture
def no_background_jobs(monkeypatch):
    """Starting a job only reports success – no thread, no job board asked."""
    monkeypatch.setattr(RUNNER, "_start", lambda *_args: True)
    monkeypatch.setattr(RUNNER, "stop", lambda: None)


def _plain_id() -> int:
    return next(a["id"] for a in users.all_accounts() if a["email"] == PLAIN_EMAIL)


def test_first_account_is_admin_and_later_ones_are_plain_users(plain_client):
    result = [(a["email"], a["role"]) for a in users.all_accounts()]
    expected = [(TEST_EMAIL, "admin"), (PLAIN_EMAIL, "user")]
    assert result == expected


def test_me_tells_the_panel_the_role(client, plain_client):
    result = (client.get("/api/auth/me").get_json()["role"], plain_client.get("/api/auth/me").get_json()["role"])
    expected = ("admin", "user")
    assert result == expected


@pytest.mark.parametrize("path", ["/api/scrape", "/api/alive", "/api/scrape/stop"])
def test_plain_user_cannot_fetch_check_or_stop(plain_client, no_background_jobs, path):
    response = plain_client.post(path, json={})

    result = (response.status_code, response.get_json())
    expected = (403, {"error": "only an admin can change the shared offers"})
    assert result == expected


@pytest.mark.parametrize("path", ["/api/scrape", "/api/alive", "/api/scrape/stop"])
def test_admin_can_fetch_check_and_stop(client, no_background_jobs, path):
    result = client.post(path, json={}).status_code
    expected = 200
    assert result == expected


def test_plain_user_still_changes_their_own_status_star_and_note(plain_client, sample_offers):
    uid = sample_offers[0]

    response = plain_client.patch(f"/api/offers/{uid}", json={"status": "applied", "starred": 1, "note": "sent"})

    offer = db.get_offer(_plain_id(), uid)
    result = (response.status_code, offer["status"], offer["starred"], offer["note"])
    expected = (200, "applied", 1, "sent")
    assert result == expected


def test_plain_user_cannot_change_the_shared_employer_link(plain_client, sample_offers):
    uid = sample_offers[0]

    response = plain_client.patch(f"/api/offers/{uid}", json={"company_url": "https://evil.example.com"})

    result = (response.status_code, db.get_offer(USER, uid)["company_url"])
    expected = (403, "")
    assert result == expected


def test_admin_changes_the_shared_employer_link(client, sample_offers):
    uid = sample_offers[0]

    client.patch(f"/api/offers/{uid}", json={"company_url": "https://alfa.example.com/jobs/1"})

    result = db.get_offer(USER, uid)["company_url"]
    expected = "https://alfa.example.com/jobs/1"
    assert result == expected


def test_admin_lists_accounts_without_password_hashes(client, plain_client):
    accounts = client.get("/api/admin/users").get_json()["users"]

    result = [sorted(a) for a in accounts]
    expected = [["created_at", "email", "id", "role"]] * 2
    assert result == expected


@pytest.mark.parametrize("method, path", [("get", "/api/admin/users"), ("patch", "/api/admin/users/1"),
                                          ("patch", "/api/admin/offers/x")])
def test_plain_user_cannot_reach_the_admin_endpoints(plain_client, method, path):
    result = getattr(plain_client, method)(path, json={"role": "user"}).status_code
    expected = 403
    assert result == expected


def test_admin_promotes_a_plain_user_who_then_may_fetch(client, plain_client, no_background_jobs):
    client.patch(f"/api/admin/users/{_plain_id()}", json={"role": "admin"})

    result = plain_client.post("/api/scrape", json={}).status_code
    expected = 200
    assert result == expected


def test_demoted_admin_loses_the_rights_at_once(client, plain_client, no_background_jobs):
    users.set_role(_plain_id(), "admin")
    plain_client.post("/api/scrape", json={})
    client.patch(f"/api/admin/users/{_plain_id()}", json={"role": "user"})

    result = plain_client.post("/api/scrape", json={}).status_code
    expected = 403
    assert result == expected


def test_the_last_admin_cannot_become_a_plain_user(client):
    response = client.patch(f"/api/admin/users/{USER}", json={"role": "user"})

    result = (response.status_code, response.get_json()["error"], users.get(USER)["role"])
    expected = (400, "the panel needs at least one admin", "admin")
    assert result == expected


def test_unknown_role_and_unknown_account_are_refused(client):
    unknown_role = client.patch(f"/api/admin/users/{USER}", json={"role": "owner"})
    unknown_account = client.patch("/api/admin/users/999", json={"role": "user"})

    result = (unknown_role.status_code, unknown_account.status_code)
    expected = (400, 404)
    assert result == expected


def test_migration_v13_makes_the_first_account_admin_and_keeps_user_data(seed, plain_client):
    uid, = seed(Offer("pracuj", "Analityk", "https://p/u", company="Alfa"))
    db_state.update_offer(USER, uid, status="applied", note="wysłane CV")
    with db.connect() as con:
        con.execute("ALTER TABLE users DROP COLUMN role")
        con.execute("UPDATE meta SET value='12' WHERE key='schema_version'")

    db.init()

    row = db.get_offer(USER, uid)
    result = ([(a["email"], a["role"]) for a in users.all_accounts()], row["status"], row["note"],
              db.get_meta("schema_version"))
    expected = ([(TEST_EMAIL, "admin"), (PLAIN_EMAIL, "user")], "applied", "wysłane CV", db_schema.SCHEMA_VERSION)
    assert result == expected
