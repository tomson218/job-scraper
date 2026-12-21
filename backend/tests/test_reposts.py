"""Reposted ads: when an offer is marked as one you have seen before."""
from __future__ import annotations

from conftest import USER

from scraper.storage import db, db_state
from scraper.offers import reposts
from scraper.parsing.models import Offer


def row(first_seen: str = "2026-11-01", **changes) -> dict:
    values = {"source": "olx", "url": f"https://example.com/{first_seen}", "location": "Kraków", "status": "new",
              "applied_cv": None, "alive": None, "first_seen": f"{first_seen}T10:00:00+00:00",
              "last_seen": f"{first_seen}T10:00:00+00:00"}
    return {**values, **changes}


def kind(*earlier: dict, location: str = "Kraków") -> str | None:
    found = reposts.find(row("2026-11-10", location=location), list(earlier))
    return found["kind"] if found else None


def test_what_you_did_with_the_earlier_ad_is_shown():
    result = [kind(row(status="applied")), kind(row(status="interview")), kind(row(status="rejected")),
              kind(row(status="hidden")), kind(row(status="rejected", applied_cv="data"))]

    expected = ["applied", "applied", "rejected", "hidden", "applied"]
    assert result == expected


def test_an_untouched_earlier_ad_counts_only_when_it_was_gone():
    result = [kind(row()), kind(row(alive="dead")), kind(row("2026-10-01"))]

    expected = [None, "reposted", "reposted"]
    assert result == expected


def test_another_city_or_a_later_ad_is_not_a_repost():
    result = [kind(row(status="rejected"), location="Gdańsk"), kind(row("2026-11-20", status="rejected"))]

    expected = [None, None]
    assert result == expected


def test_an_application_matters_more_than_a_newer_rejection():
    result = kind(row("2026-10-01", status="applied"), row("2026-11-01", status="rejected"))

    expected = "applied"
    assert result == expected


def test_offer_list_marks_the_new_link_of_a_rejected_ad(client, seed):
    old, new = seed(*(Offer(source=source, title="Data Analyst", company="ACME", location="Kraków",
                            url=f"https://example.com/{source}") for source in ("olx", "pracuj")))
    db_state.update_offer(USER, old, status="rejected")
    with db.connect() as con:
        con.execute("UPDATE offers SET first_seen='2026-01-01T10:00:00+00:00' WHERE uid=?", (old,))

    offers = {o["uid"]: o for o in client.get("/api/offers?status=all").get_json()["offers"]}

    result = [offers[new]["repost"]["kind"], offers[new]["repost"]["source"], offers[old]["repost"]]
    expected = ["rejected", "olx", None]
    assert result == expected
