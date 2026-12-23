"""Notes on many offers at once (appended, never overwritten), the "Reviewed" note filter and the remote tab."""
from __future__ import annotations

from conftest import USER

import pytest

from scraper.storage import db, db_read, db_state
from scraper.parsing.models import Offer


def offer(n: int, **kw) -> Offer:
    return Offer("pracuj", f"Analityk {n}", f"https://p/{n}", company=f"Firma {n}", **kw)


def companies(client, **params) -> set[str]:
    data = client.get("/api/offers", query_string={"status": "all", **params}).get_json()
    return {o["company"] for o in data["offers"]}


# ------------------------------------------------------------------ appending notes
def test_bulk_note_is_appended_to_the_existing_note(client, seed):
    a, b = seed(offer(1), offer(2))
    db_state.update_offer(USER, a, note="kontakt: Anna")

    response = client.post("/api/offers/bulk", json={"uids": [a, b], "note_append": "Przejrzane"}).get_json()

    result = (response, db.get_offer(USER, a)["note"], db.get_offer(USER, b)["note"])
    expected = ({"updated": 2}, "kontakt: Anna\nPrzejrzane", "Przejrzane")
    assert result == expected


def test_bulk_note_is_not_repeated(seed):
    uid, = seed(offer(1))
    db_state.update_offer(USER, uid, note="przejrzane 01.12")

    updated = db_state.append_note(USER, [uid], "Przejrzane")

    result = (updated, db.get_offer(USER, uid)["note"])
    expected = (0, "przejrzane 01.12")
    assert result == expected


def test_bulk_note_leaves_other_offers_alone(seed):
    a, b = seed(offer(1), offer(2))
    db_state.update_offer(USER, b, note="moja notatka")

    db_state.append_note(USER, [a], "Przejrzane")

    result = db.get_offer(USER, b)["note"]
    expected = "moja notatka"
    assert result == expected


@pytest.mark.parametrize("body", [{"uids": ["x"], "note_append": "  "}, {"uids": ["x"], "note_append": 5}])
def test_bulk_note_needs_text(client, body):
    r = client.post("/api/offers/bulk", json=body)

    result = (r.status_code, bool(r.get_json()["error"]))
    expected = (400, True)
    assert result == expected


# ------------------------------------------------------------------ "Reviewed" filter
@pytest.mark.parametrize("reviewed, expected", [
    ("1", {"Firma 1", "Firma 4"}),
    ("0", {"Firma 2", "Firma 3"}),
    ("", {"Firma 1", "Firma 2", "Firma 3", "Firma 4"}),
    ("x", {"Firma 1", "Firma 2", "Firma 3", "Firma 4"}),
])
def test_reviewed_note_filter(client, seed, reviewed, expected):
    """"Reviewed" (the panel's preset) and the older Polish "Przejrzane" both count; no note = not reviewed."""
    a, b, _c, d = seed(offer(1), offer(2), offer(3), offer(4))
    db_state.update_offer(USER, a, note="CV wysłane\nPrzejrzane")
    db_state.update_offer(USER, b, note="do sprawdzenia")
    db_state.update_offer(USER, d, note="Reviewed")

    result = companies(client, reviewed=reviewed)

    assert result == expected


# ------------------------------------------------------------------ remote tab
@pytest.mark.parametrize("hide_applied, expected", [
    ("1", {"Firma 1"}),
    ("", {"Firma 1", "Firma 2", "Firma 3"}),
])
def test_remote_tab_can_hide_applied_offers(client, seed, hide_applied, expected):
    new, applied, interview = seed(offer(1, remote=True), offer(2, remote=True), offer(3, remote=True))
    db_state.update_offer(USER, applied, status="applied")
    db_state.update_offer(USER, interview, status="interview")

    result = companies(client, status="remote", hide_applied=hide_applied)

    assert result == expected


def test_remote_tab_counter_leaves_out_applied_offers(seed):
    new, applied = seed(offer(1, remote=True), offer(2, remote=True))
    db_state.update_offer(USER, applied, status="applied")

    result = db_read.stats(USER)["remote"]
    expected = 1
    assert result == expected
