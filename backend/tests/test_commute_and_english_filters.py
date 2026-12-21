"""Offer list filters: driving time from home (max_min) and required English level (english)."""
from __future__ import annotations

from conftest import USER

from scraper.storage import db_checks
from scraper.parsing.models import Offer


def test_api_filters_by_commute_time_and_english(client, seed):
    near, far, unknown = seed(Offer("pracuj", "Near", "https://p/1", company="A"),
                              Offer("pracuj", "Far", "https://p/2", company="B"),
                              Offer("pracuj", "Unknown", "https://p/3", company="C"))
    db_checks.save_travel(USER, near, "home", 20, 25, "X")
    db_checks.save_travel(USER, far, "home", 90, 80, "Y")
    db_checks.save_alive(near, "ok", english="b")
    db_checks.save_alive(far, "ok", english="c")

    def titles(params: str) -> list[str]:
        return sorted(o["title"] for o in client.get(f"/api/offers?status=all&{params}").get_json()["offers"])

    result = (titles("max_min=45"), titles("english=b,c"), titles("english=none"), titles("english=a"))
    expected = (["Near"], ["Far", "Near"], ["Unknown"], [])
    assert result == expected
