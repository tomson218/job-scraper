"""Saved filter views and blocking a company from an offer."""
from __future__ import annotations

from conftest import USER

from scraper.storage import db, db_state
from scraper.offers import views
from scraper.parsing.models import Offer


def offer(n: int, company: str) -> Offer:
    return Offer("pracuj", f"Analityk {n}", f"https://p/{n}", company=company)


def test_views_keep_only_named_offer_addresses_once():
    result = views.normalize([{"name": " Remote ", "path": "/offers/remote?q=sql"},
                              {"name": "remote", "path": "/offers/all"},
                              {"name": "Elsewhere", "path": "https://example.com"},
                              {"name": "", "path": "/offers/all"}, "junk"])

    expected = [{"name": "Remote", "path": "/offers/remote?q=sql"}]
    assert result == expected


def test_saved_views_are_stored_in_the_config(client):
    view = {"name": "SQL", "path": "/offers/active?q=sql"}

    client.put("/api/config", json={"saved_views": [view]})

    result = client.get("/api/config").get_json()["saved_views"]
    expected = [view]
    assert result == expected


def test_blocking_a_company_hides_its_untouched_offers(client, seed):
    new, applied, other = seed(offer(1, "Zła Firma"), offer(2, "Zła Firma"), offer(3, "Dobra"))
    db_state.update_offer(USER, applied, status="applied")

    response = client.post("/api/rules/block-company", json={"company": "Zła Firma"}).get_json()

    result = (response, [db.get_offer(USER, u)["status"] for u in (new, applied, other)],
              client.get("/api/config").get_json()["blacklist"]["companies"])
    expected = ({"company": "Zła Firma", "total": 1}, ["hidden", "applied", "new"], ["Zła Firma"])
    assert result == expected


def test_blocking_twice_does_not_repeat_the_company(client):
    client.post("/api/rules/block-company", json={"company": "Alfa"})

    client.post("/api/rules/block-company", json={"company": "alfa"})

    result = client.get("/api/config").get_json()["blacklist"]["companies"]
    expected = ["Alfa"]
    assert result == expected


def test_blocking_needs_a_company_name(client):
    result = client.post("/api/rules/block-company", json={"company": "  "}).status_code

    expected = 400
    assert result == expected
