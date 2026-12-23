"""Application timeline: what is recorded and what the API returns."""
from __future__ import annotations

from conftest import USER

from scraper.storage import db, db_history, db_state
from scraper.parsing.models import Offer


def offer(n: int = 1) -> Offer:
    return Offer(source="olx", title=f"Data Analyst {n}", company="ACME", url=f"https://example.com/{n}")


def events(uid: str) -> list[tuple]:
    return [(e["event"], e["cv"]) for e in db_history.of_offer(USER, uid)]


def test_applying_replying_and_interview_are_recorded_in_order(client, seed):
    uid, = seed(offer())

    client.patch(f"/api/offers/{uid}", json={"status": "applied", "applied_cv": "data"})
    client.post(f"/api/offers/{uid}/followup", json={"action": "reminded"})
    client.post(f"/api/offers/{uid}/followup", json={"action": "replied"})
    client.post(f"/api/offers/{uid}/followup", json={"action": "interview"})

    result = [(e["event"], e["cv"]) for e in client.get(f"/api/offers/{uid}/history").get_json()["events"]]
    expected = [("applied", "data"), ("reminded", None), ("replied", None), ("interview", None)]
    assert result == expected


def test_a_reply_keeps_the_status_and_is_written_in_the_note(client, seed):
    uid, = seed(offer())
    db_state.update_offer(USER, uid, status="applied")

    client.post(f"/api/offers/{uid}/followup", json={"action": "replied"})

    saved = db.get_offer(USER, uid)
    result = (saved["status"], saved["note"].endswith("the company replied"))
    expected = ("applied", True)
    assert result == expected


def test_bulk_changes_are_recorded_for_every_offer(client, seed):
    first, second = seed(offer(1), offer(2))

    client.post("/api/offers/bulk", json={"uids": [first, second], "status": "rejected"})

    result = [events(first), events(second)]
    expected = [[("rejected", None)], [("rejected", None)]]
    assert result == expected


def test_notes_stars_and_the_same_status_again_add_nothing(seed):
    uid, = seed(offer())
    db_state.update_offer(USER, uid, status="interesting")

    db_state.update_offer(USER, uid, note="call them", starred=1)
    db_state.update_offer(USER, uid, status="interesting")

    result = events(uid)
    expected = [("interesting", None)]
    assert result == expected


def test_sending_another_cv_is_a_new_entry(seed):
    uid, = seed(offer())
    db_state.update_offer(USER, uid, status="applied", applied_cv="data")

    db_state.update_offer(USER, uid, status="applied", applied_cv="python")

    result = events(uid)
    expected = [("applied", "data"), ("applied", "python")]
    assert result == expected


def test_history_of_an_unknown_offer_is_not_found(client):
    result = client.get("/api/offers/missing/history").status_code

    expected = 404
    assert result == expected


def test_upgrade_starts_the_history_from_the_current_status(seed):
    applied, untouched = seed(offer(1), offer(2))
    with db.connect() as con:  # a database from before version 6: the state lived in `offers`, no history
        con.execute("UPDATE offers SET status='applied', applied_cv='data', note='sent', "
                    "status_changed='2026-01-01T00:00:00+00:00' WHERE uid=?", (applied,))
        con.execute("DROP TRIGGER tr_offer_state_insert")
        con.execute("DROP TRIGGER tr_offer_state_update")
        con.execute("DELETE FROM offer_state")
        con.execute("DELETE FROM offer_events")
        con.execute("UPDATE meta SET value='5' WHERE key='schema_version'")

    db.init()
    db.init()

    result = (events(applied), events(untouched), db.get_offer(USER, applied)["note"])
    expected = ([("applied", "data")], [], "sent")
    assert result == expected
