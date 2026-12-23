"""A rejected offer is never starred: rejecting takes the star away, starring a rejected offer brings it back."""
from __future__ import annotations

from conftest import USER

from scraper.storage import db, db_read, db_state
from scraper.storage.db_migrate_rejected import migrate_v16


def state(uid: str) -> tuple[str, int]:
    offer = db.get_offer(USER, uid)
    return offer["status"], offer["starred"]


def test_rejecting_a_starred_offer_takes_the_star_away(client, sample_offers):
    uid = sample_offers[0]
    client.patch(f"/api/offers/{uid}", json={"starred": 1})

    client.patch(f"/api/offers/{uid}", json={"status": "rejected"})

    result = state(uid)
    expected = ("rejected", 0)
    assert result == expected


def test_rejecting_an_interesting_offer_leaves_only_rejected(client, sample_offers):
    uid = sample_offers[0]
    client.patch(f"/api/offers/{uid}", json={"status": "interesting", "starred": 1})

    client.patch(f"/api/offers/{uid}", json={"status": "rejected"})

    result = state(uid)
    expected = ("rejected", 0)
    assert result == expected


def test_bulk_rejection_takes_the_stars_away(client, sample_offers):
    client.post("/api/offers/bulk", json={"uids": sample_offers, "starred": 1})

    client.post("/api/offers/bulk", json={"uids": sample_offers, "status": "rejected"})

    result = {state(uid) for uid in sample_offers}
    expected = {("rejected", 0)}
    assert result == expected


def test_starring_a_rejected_offer_brings_it_back_to_new(client, sample_offers):
    uid = sample_offers[0]
    client.patch(f"/api/offers/{uid}", json={"status": "rejected"})

    client.patch(f"/api/offers/{uid}", json={"starred": 1})

    result = state(uid)
    expected = ("new", 1)
    assert result == expected


def test_rejecting_and_starring_at_once_leaves_it_rejected(client, sample_offers):
    uid = sample_offers[0]

    client.patch(f"/api/offers/{uid}", json={"status": "rejected", "starred": 1})

    result = state(uid)
    expected = ("rejected", 0)
    assert result == expected


def test_a_rejected_offer_is_not_in_the_starred_tab(client, sample_offers):
    uid = sample_offers[0]
    db_state.update_offer(USER, uid, starred=1)
    db_state.update_offer(USER, uid, status="rejected")

    rows, total = db_read.query_offers(USER, status="starred")

    result = total
    expected = 0
    assert result == expected


def test_the_migration_takes_the_star_from_offers_already_rejected(sample_offers):
    uid = sample_offers[0]
    with db.write_lock, db.connect() as con:
        con.execute("DROP TRIGGER tr_offer_state_reject_insert")
        con.execute("INSERT INTO offer_state(user_id, uid, status, starred) VALUES (?, ?, 'rejected', 1)", (USER, uid))
        migrate_v16(con)

    result = state(uid)
    expected = ("rejected", 0)
    assert result == expected
