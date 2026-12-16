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
from scraper.storage import db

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
        10: ("none", 2, ["React", "TypeScript", "Next.js"]), 12: ("b", 3, ["C#", ".NET", "Azure"])}
EXPIRED = (17, 27)
SECTIONS = {"Remote shortlist": (0, 3, 6, 10), "Ask a friend about": (1, 12)}
#: index -> (km, minutes) by car from the home town
COMMUTE = {0: (38, 41), 1: (112, 96), 3: (9, 14), 6: (64, 58), 12: (151, 118)}


def _ago(days: int) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat(timespec="seconds")


def _in_days(days: int, hour: int) -> str:
    return (datetime.now() + timedelta(days=days)).replace(hour=hour, minute=0).strftime("%Y-%m-%dT%H:%M")


def has_offers() -> bool:
    with db.connect() as con:
        return is_present(con.execute("SELECT COUNT(*) FROM offers").fetchone()[0])


def is_sent_with_cv(status: str) -> bool:
    return status in ("applied", "interview")


def _patch_offers(client, uids: list[str]) -> None:
    for i, status in STATUS.items():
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


def _page_details(user_id: int, uids: list[str]) -> None:
    for i, (english, years, skills) in PAGE.items():
        db.save_alive(uids[i], "ok", req_years=years, page_skills=skills, english=english)
    for i in EXPIRED:
        db.save_alive(uids[i], "dead", note="404")
    for i, (km, minutes) in COMMUTE.items():
        db.save_travel(user_id, uids[i], "Jędrzejów", km, minutes, "")


def _backdate(user_id: int, uids: list[str]) -> None:
    """Spread the history over the last weeks, so follow-ups, statistics and the timeline look lived in."""
    with db.connect() as con:
        for n, uid in enumerate(uids):
            con.execute("UPDATE offers SET first_seen=? WHERE uid=?", (_ago(n % 21), uid))
        for i in STATUS:
            days = 18 - i
            con.execute("UPDATE offer_state SET status_changed=? WHERE uid=? AND user_id=?", (_ago(days), uids[i], user_id))
            con.execute("UPDATE offer_events SET at=? WHERE uid=? AND user_id=?", (_ago(days), uids[i], user_id))


def _settings(client) -> None:
    client.put("/api/config", json={
        "daily_goal": 3,
        "saved_views": [{"name": "Remote data, B2B ok", "path": "/offers/remote?group=Data+%2F+BI&cv=best&sort=fit"},
                        {"name": "Kraków junior", "path": "/offers/active?voi=malopolskie&max_level=1"}],
    })


def seed() -> list[str]:
    """Creates the demo account, its offers and everything it did with them; returns the offer uids."""
    from api import create_app
    account = users.register(EMAIL, PASSWORD)
    offers = [o.finalize() for o in catalog.offers()]
    db.upsert(offers)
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
    return uids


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
