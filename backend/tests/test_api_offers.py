"""API tests of the offer list and of changing offers (Flask test client, no internet)."""
from __future__ import annotations

import pytest


def offers(client, **params):
    r = client.get("/api/offers", query_string={"status": "all", **params})
    assert r.status_code == 200
    data = r.get_json()
    return data, {o["company"] for o in data["offers"]}


def test_list_all(client, sample_offers):
    data, companies = offers(client)
    o = data["offers"][0]

    result = {
        "total": data["total"],
        "companies": companies,
        "has_required_fields": {"uid", "title", "url", "contracts", "voivodeships", "fit"} <= o.keys(),
        "contracts_is_list": isinstance(o["contracts"], list),
        "fit": o["fit"],
    }
    expected = {
        "total": 3,
        "companies": {"Alfa", "Beta", "Gamma"},
        "has_required_fields": True,
        "contracts_is_list": True,
        "fit": None,
    }
    assert result == expected


@pytest.mark.parametrize("params, expected", [
    ({"q": "python"}, {"Beta"}),
    ({"sources": "pracuj,nofluffjobs"}, {"Alfa", "Gamma"}),
    ({"remote": "1"}, {"Gamma"}),
    ({"salary": "1"}, {"Gamma"}),
    ({"contracts": "uop"}, {"Alfa", "Gamma"}),
    ({"nob2b": "1"}, {"Alfa", "Gamma"}),
    ({"voi": "swietokrzyskie"}, {"Alfa"}),
    ({"voi": "swietokrzyskie", "voi_remote": "1"}, {"Alfa", "Gamma"}),
    ({"max_level": "1", "level_unknown": "0"}, {"Alfa"}),
])
def test_list_filters(client, sample_offers, params, expected):
    result = offers(client, **params)[1]

    assert result == expected


def test_list_pagination(client, sample_offers):
    first, _ = offers(client, limit=2, offset=0, sort="company")
    second, _ = offers(client, limit=2, offset=2, sort="company")

    result = (first["total"], second["total"], [o["company"] for o in first["offers"] + second["offers"]])
    expected = (3, 3, ["Alfa", "Beta", "Gamma"])
    assert result == expected


def test_list_limit_is_capped(client, sample_offers):
    """Does not blow up; the limit is capped at 1000."""
    data, _ = offers(client, limit=999999)

    result = data["total"]
    expected = 3
    assert result == expected


def test_fresh_tab_respects_seen(client, sample_offers):
    before = offers(client, status="fresh")[0]["total"]

    seen_status = client.post("/api/seen").status_code

    result = (before, seen_status, offers(client, status="fresh")[0]["total"])
    expected = (3, 200, 0)
    assert result == expected


def test_patch_status_star_note(client, sample_offers):
    uid = sample_offers[0]

    r = client.patch(f"/api/offers/{uid}", json={"status": "applied", "starred": 1, "note": "CV wysłane"})

    data, companies = offers(client, status="applied")
    result = {
        "status_code": r.status_code,
        "ok": r.get_json()["ok"],
        "applied": companies,
        "starred": data["offers"][0]["starred"],
        "note": data["offers"][0]["note"],
        "starred_tab": offers(client, status="starred")[1],
    }
    expected = {
        "status_code": 200,
        "ok": True,
        "applied": {"Alfa"},
        "starred": 1,
        "note": "CV wysłane",
        "starred_tab": {"Alfa"},
    }
    assert result == expected


def test_patch_rejects_unknown_status(client, sample_offers):
    r = client.patch(f"/api/offers/{sample_offers[0]}", json={"status": "deleted"})

    result = (r.status_code, "status" in r.get_json()["error"])
    expected = (400, True)
    assert result == expected


def test_rejected_offers_leave_active_tab(client, sample_offers):
    client.patch(f"/api/offers/{sample_offers[1]}", json={"status": "rejected"})

    result = offers(client, status="active")[1]
    expected = {"Alfa", "Gamma"}
    assert result == expected


def test_bulk_update(client, sample_offers):
    hidden = client.post("/api/offers/bulk", json={"uids": sample_offers[:2], "status": "hidden"}).get_json()
    hidden_companies = offers(client, status="hidden")[1]
    starred = client.post("/api/offers/bulk", json={"uids": sample_offers, "starred": True}).get_json()

    result = (hidden, hidden_companies, starred)
    expected = ({"updated": 2}, {"Alfa", "Beta"}, {"updated": 3})
    assert result == expected


@pytest.mark.parametrize("body", [{"uids": ["x"]}, {"uids": ["x"], "status": "nope"}])
def test_bulk_validation(client, body):
    r = client.post("/api/offers/bulk", json=body)

    result = (r.status_code, bool(r.get_json()["error"]))
    expected = (400, True)
    assert result == expected
