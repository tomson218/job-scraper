"""Named offer sections: storage, the API, the `section` filter of the offer list, the migration."""
from __future__ import annotations

import pytest
from conftest import USER

from scraper.accounts import users
from scraper.storage import db, db_schema, db_sections, db_state
from scraper.parsing.models import Offer

OTHER_EMAIL = "other@example.com"


def test_a_section_lists_the_offers_added_to_it(client, sample_offers):
    junior, _, analyst = sample_offers
    section = client.post("/api/sections", json={"name": "To ask about"}).get_json()
    client.post(f"/api/sections/{section['id']}/offers", json={"uids": [junior, analyst]})

    offers = client.get(f"/api/offers?status=all&section={section['id']}").get_json()["offers"]

    result = sorted(o["uid"] for o in offers)
    expected = sorted([junior, analyst])
    assert result == expected


def test_adding_an_offer_twice_counts_it_once(client, sample_offers):
    junior, *_ = sample_offers
    section_id = client.post("/api/sections", json={"name": "Shortlist"}).get_json()["id"]
    client.post(f"/api/sections/{section_id}/offers", json={"uids": [junior]})

    second = client.post(f"/api/sections/{section_id}/offers", json={"uids": [junior, "no-such-uid"]}).get_json()

    result = (second["updated"], client.get("/api/sections").get_json()["sections"][0]["count"])
    expected = (0, 1)
    assert result == expected


def test_an_offer_card_says_which_sections_it_is_in(client, sample_offers):
    junior, *_ = sample_offers
    first = client.post("/api/sections", json={"name": "A"}).get_json()["id"]
    second = client.post("/api/sections", json={"name": "B"}).get_json()["id"]
    for section_id in (first, second):
        client.post(f"/api/sections/{section_id}/offers", json={"uids": [junior]})

    offers = client.get("/api/offers?status=all").get_json()["offers"]

    result = next(o["sections"] for o in offers if o["uid"] == junior)
    expected = [first, second]
    assert result == expected


def test_removing_an_offer_and_deleting_a_section_keep_the_offer_state(client, sample_offers):
    junior, senior, _ = sample_offers
    db_state.update_offer(USER, junior, starred=1, note="call back")
    section_id = client.post("/api/sections", json={"name": "Shortlist"}).get_json()["id"]
    client.post(f"/api/sections/{section_id}/offers", json={"uids": [junior, senior]})

    removed = client.post(f"/api/sections/{section_id}/offers/remove", json={"uids": [senior]}).get_json()
    deleted = client.delete(f"/api/sections/{section_id}").status_code

    offer = db.get_offer(USER, junior)
    result = (removed["updated"], deleted, client.get("/api/sections").get_json()["sections"],
              offer["starred"], offer["note"])
    expected = (1, 200, [], 1, "call back")
    assert result == expected


@pytest.mark.parametrize("name, error", [
    ("   ", "give the section a name"),
    ("to ask ABOUT", 'a section named "to ask ABOUT" already exists'),
])
def test_a_section_needs_a_new_non_empty_name(client, name, error):
    client.post("/api/sections", json={"name": "To ask about"})

    response = client.post("/api/sections", json={"name": name})

    result = (response.status_code, response.get_json()["error"])
    expected = (400, error)
    assert result == expected


def test_a_name_is_tidied_and_cut(client):
    long_name = "  Remote   " + "x" * 100

    result = client.post("/api/sections", json={"name": long_name}).get_json()["name"]

    expected = ("Remote " + "x" * 100)[:db_sections.MAX_NAME_LENGTH]
    assert result == expected


def test_renaming_keeps_the_offers(client, sample_offers):
    junior, *_ = sample_offers
    section_id = client.post("/api/sections", json={"name": "Old"}).get_json()["id"]
    client.post(f"/api/sections/{section_id}/offers", json={"uids": [junior]})

    renamed = client.patch(f"/api/sections/{section_id}", json={"name": "New"}).get_json()

    result = (renamed["name"], renamed["count"])
    expected = ("New", 1)
    assert result == expected


def test_there_is_a_limit_of_sections(client, monkeypatch):
    monkeypatch.setattr(db_sections, "MAX_SECTIONS", 2)
    for name in ("A", "B"):
        client.post("/api/sections", json={"name": name})

    response = client.post("/api/sections", json={"name": "C"})

    result = (response.status_code, response.get_json()["error"])
    expected = (400, "you can have at most 2 sections")
    assert result == expected


def test_adding_offers_needs_a_uids_list(client):
    section_id = client.post("/api/sections", json={"name": "A"}).get_json()["id"]

    result = client.post(f"/api/sections/{section_id}/offers", json={"uids": "abc"}).status_code

    expected = 400
    assert result == expected


def test_another_users_section_is_not_found_and_filters_nothing(client, sample_offers):
    other = users.register(OTHER_EMAIL, "another long password")
    theirs = db_sections.create(other["id"], "Theirs")
    db_sections.add(other["id"], theirs["id"], list(sample_offers))
    sid = theirs["id"]

    result = (
        client.post(f"/api/sections/{sid}/offers", json={"uids": list(sample_offers)}).status_code,
        client.patch(f"/api/sections/{sid}", json={"name": "Mine"}).status_code,
        client.delete(f"/api/sections/{sid}").status_code,
        client.get("/api/sections").get_json()["sections"],
        client.get(f"/api/offers?status=all&section={sid}").get_json()["total"],
    )
    expected = (404, 404, 404, [], 0)
    assert result == expected


def test_the_uids_of_a_section_can_be_selected_all_at_once(client, sample_offers):
    junior, *_ = sample_offers
    section_id = client.post("/api/sections", json={"name": "A"}).get_json()["id"]
    client.post(f"/api/sections/{section_id}/offers", json={"uids": [junior]})

    result = client.get(f"/api/offers/uids?status=all&section={section_id}").get_json()

    expected = {"uids": [junior], "total": 1}
    assert result == expected


def test_migration_v12_adds_sections_and_keeps_user_data(seed):
    uid, = seed(Offer("pracuj", "Analyst", "https://p/s"))
    db_state.update_offer(USER, uid, status="applied", note="wysłane CV")
    with db.connect() as con:
        con.execute("DROP TABLE offer_section_items")
        con.execute("DROP TABLE offer_sections")
        con.execute("UPDATE meta SET value='11' WHERE key='schema_version'")

    db.init()

    row = db.get_offer(USER, uid)
    result = (row["status"], row["note"], db_sections.all_of(USER), db.get_meta("schema_version"))
    expected = ("applied", "wysłane CV", [], db_schema.SCHEMA_VERSION)
    assert result == expected
