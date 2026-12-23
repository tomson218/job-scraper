"""Per-account data: every account has its own offer state, settings, history and CV files; the scraped offers and
the scraping settings are shared; everything from before accounts existed belongs to user 1 (the owner)."""
from __future__ import annotations

import io
import json

import pytest

from conftest import USER
from scraper.settings import config, settings_store
from scraper.cv import cv_files
from scraper.storage import db
from scraper.jobs import runner
from scraper.accounts import users
from scraper.parsing.models import Offer

SECOND_EMAIL = "second@example.com"
SECOND_PASSWORD = "another long password"


def offer(n: int, **kw) -> Offer:
    return Offer("pracuj", f"Python Developer {n}", f"https://p/{n}", company=f"Firma {n}", location="Kielce", **kw)


@pytest.fixture
def second(app):
    """A second account (id 2), logged in."""
    account = users.register(SECOND_EMAIL, SECOND_PASSWORD)
    browser = app.test_client()
    browser.post("/api/auth/login", json={"email": SECOND_EMAIL, "password": SECOND_PASSWORD})
    browser.user_id = account["id"]
    return browser


def listed(browser, uid: str) -> dict:
    offers = browser.get("/api/offers?status=all").get_json()["offers"]
    return next(o for o in offers if o["uid"] == uid)


def state(browser, uid: str) -> tuple:
    o = listed(browser, uid)
    return o["status"], o["starred"], o["note"]


# ----------------------------------------------------------------- offers

def test_a_new_account_sees_every_offer_untouched(client, second, seed):
    uid, = seed(offer(1))
    client.patch(f"/api/offers/{uid}", json={"status": "applied", "starred": 1, "note": "sent the CV"})

    result = {"owner": state(client, uid), "second": state(second, uid), "second_id": second.user_id}
    expected = {"owner": ("applied", 1, "sent the CV"), "second": ("new", 0, ""), "second_id": 2}
    assert result == expected


def test_changes_of_one_account_never_touch_the_other(client, second, seed):
    uid, = seed(offer(1))
    client.patch(f"/api/offers/{uid}", json={"status": "interesting"})

    second.patch(f"/api/offers/{uid}", json={"status": "rejected", "note": "not for me"})
    second.post("/api/offers/bulk", json={"uids": [uid], "starred": 1})

    result = {"owner": state(client, uid), "second": state(second, uid)}
    expected = {"owner": ("interesting", 0, ""), "second": ("new", 1, "not for me")}  # a star un-rejects
    assert result == expected


def test_counters_and_history_are_per_account(client, second, seed):
    uid, = seed(offer(1))
    client.patch(f"/api/offers/{uid}", json={"status": "applied"})

    owner_stats = client.get("/api/meta").get_json()["stats"]["by_status"]
    second_stats = second.get("/api/meta").get_json()["stats"]["by_status"]
    owner_history = [e["event"] for e in client.get(f"/api/offers/{uid}/history").get_json()["events"]]
    second_history = second.get(f"/api/offers/{uid}/history").get_json()["events"]

    result = (owner_stats, second_stats, owner_history, second_history)
    expected = ({"applied": 1}, {"new": 1}, ["applied"], [])
    assert result == expected


def test_mark_as_reviewed_is_per_account(client, second):
    client.post("/api/seen")

    result = (bool(client.get("/api/meta").get_json()["last_seen_at"]), second.get("/api/meta").get_json()["last_seen_at"])
    expected = (True, "")
    assert result == expected


# ----------------------------------------------------------------- settings

def test_personal_settings_are_per_account_and_search_phrases_shared(client, second):
    rule = {"id": "mine", "name": "Mine", "enabled": True, "when": {"remote": True}, "action": {"starred": 1}}
    client.put("/api/config", json={"keywords": ["Rust"], "rules": [rule], "home": {"name": "Kraków"}})

    owner, other = client.get("/api/config").get_json(), second.get("/api/config").get_json()

    result = {"owner": ([r["id"] for r in owner["rules"]], owner["home"]["name"], owner["keywords"]),
              "second": ([r["id"] for r in other["rules"]], other["home"]["name"], other["keywords"])}
    expected = {"owner": (["mine"], "Kraków", ["Rust"]),
                "second": ([r["id"] for r in settings_store.load(2)["rules"]], "Jędrzejów", ["Rust"])}
    assert result == expected


def test_a_second_account_changing_phrases_keeps_the_owners_personal_settings(client, second):
    client.put("/api/config", json={"home": {"name": "Kraków"}})

    second.put("/api/config", json={"keywords": ["Go"], "home": {"name": "Gdańsk"}})

    result = (settings_store.load(USER)["home"]["name"], settings_store.load(USER)["keywords"],
              json.loads(config.USER_PATH.read_text(encoding="utf-8"))["home"]["name"])
    expected = ("Kraków", ["Go"], "Kraków")
    assert result == expected


def test_cv_files_are_per_account(client, second):
    client.post("/api/cv/data/file", data={"file": (io.BytesIO(b"Python SQL"), "cv.txt")},
                content_type="multipart/form-data")

    with client.get("/api/cv/data/file") as own, second.get("/api/cv/data/file") as other:
        result = (own.status_code, other.status_code)
    expected = (200, 404)
    assert result == expected


# ----------------------------------------------------------------- data from before accounts

def test_offer_state_from_before_accounts_belongs_to_user_1(seed):
    applied, untouched = seed(offer(1), offer(2))
    users.register(SECOND_EMAIL, SECOND_PASSWORD)
    with db.connect() as con:  # a version 8 database: the state lived in `offers`
        con.execute("UPDATE offers SET status='applied', starred=1, note='sent', applied_cv='data', "
                    "travel_km=42 WHERE uid=?", (applied,))
        con.execute("DELETE FROM offer_state")
        con.execute("UPDATE meta SET value='8' WHERE key='schema_version'")

    db.init()

    owner, other = db.get_offer(USER, applied), db.get_offer(2, applied)
    result = {"owner": (owner["status"], owner["starred"], owner["note"], owner["applied_cv"], owner["travel_km"]),
              "second": (other["status"], other["starred"], other["note"], other["applied_cv"], other["travel_km"]),
              "untouched": db.get_offer(USER, untouched)["status"]}
    expected = {"owner": ("applied", 1, "sent", "data", 42.0), "second": ("new", 0, "", None, None),
                "untouched": "new"}
    assert result == expected


def test_settings_from_before_accounts_become_user_1s(tmp_path):
    rule = {"id": "old", "name": "Old rule", "enabled": True, "when": {"remote": True}, "action": {"starred": 1}}
    config.save({"rules": [rule], "home": {"name": "Kielce"}})
    with db.connect() as con:  # a version 9 database: no settings rows yet
        con.execute("DELETE FROM user_settings")
        con.execute("UPDATE meta SET value='9' WHERE key='schema_version'")

    db.init()

    owner, newcomer = settings_store.load(USER), settings_store.load(2)
    result = {"owner": ([r["id"] for r in owner["rules"]], owner["home"]["name"]),
              "newcomer": ("old" in [r["id"] for r in newcomer["rules"]], newcomer["home"]["name"])}
    # version 14 puts the "remote from abroad only" rule in front of stored rules
    expected = {"owner": (["abroad_remote", "old"], "Kielce"), "newcomer": (False, "Jędrzejów")}
    assert result == expected


def test_cv_files_from_before_accounts_move_to_user_1():
    legacy = config.DATA_DIR / "cv" / "data"
    legacy.mkdir(parents=True)
    (legacy / "cv.txt").write_text("Python", encoding="utf-8")
    with db.connect() as con:  # a version 13 database: CV files still on disk
        con.execute("UPDATE meta SET value='13' WHERE key='schema_version'")

    db.init()

    found = cv_files.get(USER, "data")
    result = (found, (config.DATA_DIR / "cv").exists(), cv_files.get(2, "data"))
    expected = (cv_files.CvFile("cv.txt", b"Python"), False, None)
    assert result == expected


# ----------------------------------------------------------------- background jobs

def test_after_a_fetch_every_account_gets_its_own_rules(monkeypatch, seed):
    users.register(SECOND_EMAIL, SECOND_PASSWORD)
    no_blacklist = {"titles": [], "companies": [], "phrases": []}
    star_all = {"id": "star", "name": "Star", "enabled": True, "when": {}, "action": {"starred": 1}}
    hide_all = {"id": "hide", "name": "Hide", "enabled": True, "when": {}, "action": {"status": "hidden"}}
    settings_store.save(USER, {**settings_store.load(USER), "rules": [star_all], "blacklist": no_blacklist})
    settings_store.save(2, {**settings_store.load(2), "rules": [hide_all], "blacklist": no_blacklist})
    uid, = seed(offer(1))
    monkeypatch.setattr("scraper.jobs.runner.ALL", [])

    runner.Runner().run(check_alive=False)

    owner, other = db.get_offer(USER, uid), db.get_offer(2, uid)
    result = ((owner["status"], owner["starred"]), (other["status"], other["starred"]))
    expected = (("new", 1), ("hidden", 0))
    assert result == expected


def test_online_check_looks_for_the_phrases_of_every_account():
    users.register(SECOND_EMAIL, SECOND_PASSWORD)
    settings_store.save(USER, {**settings_store.load(USER), "blacklist": {"titles": [], "companies": [],
                                                                         "phrases": ["Java"]}})
    settings_store.save(2, {**settings_store.load(2), "blacklist": {"titles": [], "companies": [],
                                                                   "phrases": ["PHP", "Java"]}})

    result = settings_store.blacklist_phrases_of_everyone(users.all_ids())
    expected = ["Java", "PHP"]
    assert result == expected


def test_an_endpoint_without_a_login_never_falls_back_to_user_1(app):
    from api.session import NoUserError, current_user_id

    with app.test_request_context("/api/offers"), pytest.raises(NoUserError):
        current_user_id()
