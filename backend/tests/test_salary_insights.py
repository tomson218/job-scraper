"""Typical pay per job category and region, and how an offer compares."""
from __future__ import annotations

from scraper.insights import salary_insights
from scraper.parsing.models import Offer


def row(pay: float, voivodeship: str = ",malopolskie,", category: str = "data", currency: str = "PLN") -> dict:
    return {"category": category, "voivodeship": voivodeship, "salary_month_min": pay,
            "salary_month_max": pay, "salary_currency": currency}


def test_typical_pay_is_the_median_of_comparable_offers():
    offers = [row(pay) for pay in (8000, 9000, 10000, 11000, 50000)]
    ignored = [row(30000, currency="EUR"), row(30000, category="warehouse"), row(30000, category="other"), row(5)]

    result = salary_insights.table(offers + ignored)[("data", "malopolskie")]

    expected = {"typical": 10000, "count": 5}
    assert result == expected


def test_too_few_offers_give_no_typical_pay():
    result = salary_insights.table([row(10000)] * 4)

    expected = {}
    assert result == expected


def test_offer_is_above_below_or_typical():
    typical_pay = salary_insights.table([row(10000)] * 5)

    found = [salary_insights.compare(row(pay), typical_pay) for pay in (12000, 8000, 10500)]

    result = [(c["verdict"], c["difference"], c["group"]) for c in found]
    expected = [("above", 20, "Data & BI"), ("below", -20, "Data & BI"), ("typical", 5, "Data & BI")]
    assert result == expected


def test_region_with_too_few_offers_is_compared_with_all_poland():
    typical_pay = salary_insights.table([row(10000)] * 5 + [row(20000, ",pomorskie,")])

    result = salary_insights.compare(row(20000, ",pomorskie,"), typical_pay)["region"]

    expected = "all Poland"
    assert result == expected


def test_list_and_report_show_the_comparison(client, seed):
    seed(*(Offer(source="olx", title=f"Data Analyst {n}", company=f"Firm {n}", location="Kraków",
                 url=f"https://example.com/{n}", salary_min=10000, salary_max=10000, salary_currency="PLN",
                 salary_period="month") for n in range(5)))

    offers = client.get("/api/offers?status=all").get_json()["offers"]
    report = client.get("/api/market/salaries").get_json()

    result = [offers[0]["salary_compare"]["verdict"],
              [(r["group"], r["region"], r["typical"]) for r in report["rows"]]]
    expected = ["typical", [("Data & BI", "all Poland", 10000), ("Data & BI", "małopolskie", 10000)]]
    assert result == expected


def salaried(n: int, title: str = "Data Analyst") -> list[Offer]:
    return [Offer("pracuj", title, f"https://p/s{n}-{i}", company=f"C{i}", location="Kraków",
                  salary_min=10000, salary_max=10000, salary_currency="PLN", salary_period="month")
            for i in range(n)]


def test_typical_pay_is_reused_while_the_offers_stay_the_same(seed, monkeypatch):
    seed(*salaried(5))
    salary_insights.load()
    built = []
    monkeypatch.setattr(salary_insights, "table", lambda *a: built.append(a) or {})

    salary_insights.load()

    result = len(built)
    expected = 0
    assert result == expected


def test_typical_pay_is_counted_again_after_new_offers(seed):
    seed(*salaried(4))
    salary_insights.load()
    seed(*salaried(1, title="Data Engineer"))

    result = salary_insights.load().get(("data", None))

    expected = {"typical": 10000, "count": 5}
    assert result == expected
