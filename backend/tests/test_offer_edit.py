"""An admin's corrections of the shared offers: checks, computed columns, and a new fetch that keeps them."""
from __future__ import annotations

import pytest

from conftest import USER
from scraper.offers import offer_edit
from scraper.parsing.models import Offer
from scraper.storage import db


def test_admin_corrects_the_title_and_every_account_sees_it(client, plain_client, sample_offers):
    uid = sample_offers[0]

    response = client.patch(f"/api/admin/offers/{uid}", json={"title": "  SQL Developer  "})

    seen_by_plain_user = plain_client.get("/api/offers?status=all").get_json()["offers"]
    result = (response.status_code, next(o["title"] for o in seen_by_plain_user if o["uid"] == uid))
    expected = (200, "SQL Developer")
    assert result == expected


def test_salary_change_computes_the_monthly_pay_again(client, sample_offers):
    uid = sample_offers[0]

    client.patch(f"/api/admin/offers/{uid}", json={"salary_min": 50, "salary_max": 60, "salary_period": "hour"})

    row = db.get_offer(USER, uid)
    result = (row["salary_month_min"], row["salary_month_max"])
    expected = (8400, 10080)
    assert result == expected


def test_location_change_computes_the_voivodeship_again(client, sample_offers):
    uid = sample_offers[0]

    client.patch(f"/api/admin/offers/{uid}", json={"location": "Kraków"})

    result = db.get_offer(USER, uid)["voivodeship"]
    expected = ",malopolskie,"
    assert result == expected


def test_next_fetch_keeps_the_correction_but_updates_the_rest(client, seed):
    uid, = seed(Offer("pracuj", "Analityk danych", "https://p/a", company="Alfa", location="Kielce"))
    client.patch(f"/api/admin/offers/{uid}", json={"title": "Data Analyst"})

    seed(Offer("pracuj", "Analityk danych", "https://p/a", company="Alfa Sp. z o.o.", location="Kielce"))

    row = db.get_offer(USER, uid)
    result = (row["title"], row["company"], row["edited_fields"])
    expected = ("Data Analyst", "Alfa Sp. z o.o.", ",title,")
    assert result == expected


def test_unknown_offer_is_404(client):
    result = client.patch("/api/admin/offers/nope", json={"title": "X"}).status_code
    expected = 404
    assert result == expected


@pytest.mark.parametrize("body, message", [
    ({}, "give at least one of: title, company, location, salary_text, salary_currency, salary_min, salary_max, "
         "level, salary_period, work_mode, remote, company_url"),
    ({"url": "https://x"}, "these fields cannot be edited: url"),
    ({"title": " "}, "the title cannot be empty"),
    ({"salary_min": -1}, "salary_min must be a number of at least 0 (or null)"),
    ({"salary_min": True}, "salary_min must be a number of at least 0 (or null)"),
    ({"level": "boss"}, "level must be one of: '', 'junior', 'mid', 'senior'"),
    ({"company_url": "ftp://x"}, "the link must start with http:// or https://"),
    ({"company": 5}, "company must be text"),
])
def test_bad_corrections_are_refused_with_a_reason(client, sample_offers, body, message):
    response = client.patch(f"/api/admin/offers/{sample_offers[0]}", json=body)

    result = (response.status_code, response.get_json()["error"])
    expected = (400, message)
    assert result == expected


def test_lowest_salary_above_the_highest_is_refused():
    with pytest.raises(offer_edit.EditError) as raised:
        offer_edit.columns({"salary_min": None, "salary_max": 10000}, {"salary_min": 12000})

    result = str(raised.value)
    expected = "the lowest salary cannot be higher than the highest"
    assert result == expected
