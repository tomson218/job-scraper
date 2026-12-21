"""Fills an EMPTY data folder with a made-up demo account and offers – for README screenshots and the recording.

    JOBS_DATA_DIR=/tmp/demo-data python -m scraper.demo.seed

Refuses to touch a database that already has offers, so it can never mix demo data into real data.
"""
from __future__ import annotations

import sys
from datetime import datetime, timedelta, timezone

from scraper.accounts import users
from scraper.common.predicates import is_present
from scraper.demo import catalog
from scraper.storage import db, db_checks, db_save

EMAIL = "demo@example.com"
PASSWORD = "demo password 2026"

#: offer index -> what the demo account did with it (indexes into catalog.offers())
STATUS = {1: "interesting", 2: "interesting", 4: "applied", 5: "applied", 7: "applied", 9: "interview",
          11: "interview", 14: "rejected", 15: "rejected", 16: "hidden"}
STARRED = (1, 3, 5, 6, 9, 10, 12, 19, 21, 24)
NOTES = {1: "Reviewed\nAsk about the Airflow version", 5: "CV sent, recruiter: Anna (made up)",
         9: "Technical call with the team lead", 3: "Reviewed"}
#: index -> (English level, required years, skills read from the page)
PAGE = {0: ("b", 1, ["Python", "SQL", "Airflow", "Docker"]), 1: ("b", 2, ["Python", "SQL", "Spark", "AWS"]),
        3: ("c", None, ["Power BI", "SQL", "DAX"]), 6: ("a", 0, ["Python", "Flask", "SQL"]),
        10: ("", 2, ["React", "TypeScript", "Next.js"]), 12: ("b", 3, ["C#", ".NET", "Azure"])}
EXPIRED = (17, 27)
#: index -> the steps of an application, oldest first: statuses, then follow-ups (reminded / replied)
JOURNEYS = {4: ("interesting", "applied", "reminded", "replied"), 5: ("applied", "reminded"),
            9: ("interesting", "applied", "replied", "interview")}
FOLLOW_UPS = ("reminded", "replied")
#: days between two steps of an application
STEP_DAYS = 3
SECTIONS = {"Remote shortlist": (0, 3, 6, 10), "Ask a friend about": (1, 12)}
#: index -> (km, minutes) by car from the home town
COMMUTE = {0: (38, 41), 1: (112, 96), 3: (9, 14), 6: (64, 58), 12: (151, 118)}


def _ago(days: int, minutes: int = 0) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days, minutes=minutes)).isoformat(timespec="seconds")


def _in_days(days: int, hour: int) -> str:
    return (datetime.now() + timedelta(days=days)).replace(hour=hour, minute=0).strftime("%Y-%m-%dT%H:%M")


def has_offers() -> bool:
    with db.connect() as con:
        return is_present(con.execute("SELECT COUNT(*) FROM offers").fetchone()[0])


def is_sent_with_cv(status: str) -> bool:
    return status in ("applied", "interview")


def is_follow_up(step: str) -> bool:
    return step in FOLLOW_UPS


def _journeys(client, uids: list[str]) -> None:
    for i, steps in JOURNEYS.items():
        for step in steps:
            if is_follow_up(step):
                client.post(f"/api/offers/{uids[i]}/followup", json={"action": step})
                continue
            body = {"status": step, **({"applied_cv": "data"} if is_sent_with_cv(step) else {})}
            client.patch(f"/api/offers/{uids[i]}", json=body)


def _patch_offers(client, uids: list[str]) -> None:
    _journeys(client, uids)
    for i, status in STATUS.items():
        if i in JOURNEYS:
            continue
        body = {"status": status, **({"applied_cv": "data"} if is_sent_with_cv(status) else {})}
        client.patch(f"/api/offers/{uids[i]}", json=body)
    client.patch(f"/api/offers/{uids[9]}", json={"interview_at": _in_days(2, 10)})
    client.patch(f"/api/offers/{uids[11]}", json={"interview_at": _in_days(6, 13)})
    client.post("/api/offers/bulk", json={"uids": [uids[i] for i in STARRED], "starred": 1})
    for i, note in NOTES.items():
        client.patch(f"/api/offers/{uids[i]}", json={"note": note})


def _sections(client, uids: list[str]) -> None:
    for name, picked in SECTIONS.items():
        section = client.post("/api/sections", json={"name": name}).get_json()
        client.post(f"/api/sections/{section['id']}/offers", json={"uids": [uids[i] for i in picked]})


#: English levels the other offers ask for, in turn ("" = the offer does not say)
ENGLISH = ("b", "", "c", "b", "a", "")


def _commute(i: int) -> tuple[int, int]:
    """A made-up drive from the home town: 5–160 km, about a minute per km."""
    km = 5 + (i * 37) % 156
    return COMMUTE.get(i, (km, round(km * 0.95 + 6)))


def _page_details(user_id: int, uids: list[str]) -> None:
    for i, uid in enumerate(uids):
        english, years, skills = PAGE.get(i, (ENGLISH[i % len(ENGLISH)], None, []))
        db_checks.save_alive(uid, "ok", req_years=years, page_skills=skills, english=english)
        db_checks.save_travel(user_id, uid, "Jędrzejów", *_commute(i), "")
    for i in EXPIRED:
        db_checks.save_alive(uids[i], "dead", note="404")


def _backdate(user_id: int, uids: list[str]) -> None:
    """Spread the history over the last weeks, so follow-ups, statistics and the timeline look lived in."""
    with db.connect() as con:
        for n, uid in enumerate(uids):
            con.execute("UPDATE offers SET first_seen=? WHERE uid=?", (_ago(n % 21, minutes=10), uid))
        for i in STATUS:
            days = 18 - i
            con.execute("UPDATE offer_state SET status_changed=? WHERE uid=? AND user_id=?", (_ago(days), uids[i], user_id))
            events = con.execute("SELECT id FROM offer_events WHERE uid=? AND user_id=? ORDER BY id",
                                 (uids[i], user_id)).fetchall()
            first = days + STEP_DAYS * (len(events) - 1)
            for n, event in enumerate(events):
                con.execute("UPDATE offer_events SET at=? WHERE id=?", (_ago(first - STEP_DAYS * n), event["id"]))


def _repost(client) -> str:
    """The old ad is rejected and was last seen long ago, so the new one is a repost, not a variant of it."""
    old, new = catalog.repost_pair()
    new.published_at = _ago(0)  # put up again today: the top of the list
    old, new = old.finalize(), new.finalize()
    db_save.upsert([old])
    with db.connect() as con:
        con.execute("UPDATE offers SET first_seen=?, last_seen=? WHERE uid=?", (_ago(45), _ago(40), old.uid))
    client.patch(f"/api/offers/{old.uid}", json={"status": "rejected"})
    db_save.upsert([new])
    return new.uid


def _settings(client) -> None:
    client.put("/api/config", json={
        "daily_goal": 3,
        "saved_views": [{"name": "Remote data, B2B ok", "path": "/offers/remote?categories=data&cv=best&sort=fit"},
                        {"name": "Kraków junior", "path": "/offers/active?voi=malopolskie&max_level=1"}],
    })


def seed() -> list[str]:
    """Creates the demo account, its offers and everything it did with them; returns the offer uids."""
    from api import create_app
    account = users.register(EMAIL, PASSWORD)
    offers = [o.finalize() for o in catalog.offers()]
    db_save.upsert(offers)
    uids = [o.uid for o in offers]
    client = create_app().test_client()
    client.post("/api/auth/login", json={"email": EMAIL, "password": PASSWORD})
    csrf = client.get_cookie("csrf_access_token")
    client.environ_base["HTTP_X_CSRF_TOKEN"] = csrf.value if is_present(csrf) else ""
    _settings(client)
    _patch_offers(client, uids)
    _sections(client, uids)
    _page_details(account["id"], uids)
    _backdate(account["id"], uids)
    return [*uids, _repost(client)]


def main() -> int:
    db.init()
    if has_offers():
        print(f"{db.DB_PATH} already has offers – the demo fills only an empty data folder (set JOBS_DATA_DIR).")
        return 1
    uids = seed()
    print(f"Demo data: {len(uids)} offers in {db.DB_PATH}\n  log in as {EMAIL} / {PASSWORD}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
