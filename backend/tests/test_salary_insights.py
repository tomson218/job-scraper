"""Typical pay per job title group and region, and how an offer compares."""
from __future__ import annotations

from conftest import USER

from scraper.settings import config, settings_store
from scraper.insights import salary_insights
from scraper.parsing.models import Offer

GROUPS = [{"name": "Data", "patterns": ["data"]}]


def row(pay: float, voivodeship: str = ",malopolskie,", title: str = "Data Analyst", currency: str = "PLN") -> dict:
    return {"title": title, "voivodeship": voivodeship, "salary_month_min": pay, "salary_month_max": pay,
            "salary_currency": currency}


def test_typical_pay_is_the_median_of_comparable_offers():
    offers = [row(pay) for pay in (8000, 9000, 10000, 11000, 50000)]
    ignored = [row(30000, currency="EUR"), row(30000, title="Driver"), row(5)]

    result = salary_insights.table(offers + ignored, GROUPS)[("Data", "malopolskie")]

    expected = {"typical": 10000, "count": 5}
    assert result == expected


def test_too_few_offers_give_no_typical_pay():
    result = salary_insights.table([row(10000)] * 4, GROUPS)

    expected = {}
    assert result == expected


def test_offer_is_above_below_or_typical():
    typical_pay = salary_insights.table([row(10000)] * 5, GROUPS)

    found = [salary_insights.compare(row(pay), GROUPS, typical_pay) for pay in (12000, 8000, 10500)]

    result = [(c["verdict"], c["difference"]) for c in found]
    expected = [("above", 20), ("below", -20), ("typical", 5)]
    assert result == expected


def test_region_with_too_few_offers_is_compared_with_all_poland():
    typical_pay = salary_insights.table([row(10000)] * 5 + [row(20000, ",pomorskie,")], GROUPS)

    result = salary_insights.compare(row(20000, ",pomorskie,"), GROUPS, typical_pay)["region"]

    expected = "all Poland"
    assert result == expected


def test_list_and_report_show_the_comparison(client, seed):
    settings_store.save(USER, {"title_groups": GROUPS})
    seed(*(Offer(source="olx", title=f"Data Analyst {n}", company=f"Firm {n}", location="Kraków",
                 url=f"https://example.com/{n}", salary_min=10000, salary_max=10000, salary_currency="PLN",
                 salary_period="month") for n in range(5)))

    offers = client.get("/api/offers?status=all").get_json()["offers"]
    report = client.get("/api/market/salaries").get_json()

    result = [offers[0]["salary_compare"]["verdict"], [(r["region"], r["typical"]) for r in report["rows"]]]
    expected = ["typical", [("all Poland", 10000), ("małopolskie", 10000)]]
    assert result == expected
