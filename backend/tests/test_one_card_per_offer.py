"""The same offer on several job boards is shown as one card (scraper/storage/db_conditions.OTHER_BOARD_COPY)."""
from __future__ import annotations

from conftest import USER

from scraper.storage import db, db_checks, db_state
from scraper.parsing.models import Offer


def seed_copies(seed) -> tuple[str, str]:
    first, copy = seed(Offer("pracuj", "Data Analyst", "https://p/1", company="Alfa"),
                       Offer("justjoin", "Data Analyst", "https://j/1", company="Alfa"))
    with db.connect() as con:
        con.execute("UPDATE offers SET first_seen='2026-12-01T10:00:00+00:00' WHERE uid=?", (first,))
        con.execute("UPDATE offers SET first_seen='2026-12-03T10:00:00+00:00' WHERE uid=?", (copy,))
    return first, copy


def shown(client) -> list[tuple[str, list[str]]]:
    offers = client.get("/api/offers?status=all").get_json()["offers"]
    return [(o["source"], [a["source"] for a in o["also_on"]]) for o in offers]


def test_a_copy_from_another_board_is_folded_into_the_first_card(client, seed):
    seed_copies(seed)

    result = shown(client)
    expected = [("pracuj", ["justjoin"])]
    assert result == expected


def test_a_copy_the_user_acted_on_stays_visible(client, seed):
    _, copy = seed_copies(seed)
    db_state.update_offer(USER, copy, status="applied")

    result = sorted(source for source, _ in shown(client))
    expected = ["justjoin", "pracuj"]
    assert result == expected


def test_the_copy_takes_over_when_the_first_one_expired(client, seed):
    first, _ = seed_copies(seed)
    db_checks.save_alive(first, "dead", "removed")

    result = [source for source, _ in shown(client)]
    expected = ["justjoin", "pracuj"]
    assert sorted(result) == expected


def test_a_copy_found_much_later_is_a_repost_with_its_own_card(client, seed):
    _, copy = seed_copies(seed)
    with db.connect() as con:
        con.execute("UPDATE offers SET first_seen='2026-12-20T10:00:00+00:00' WHERE uid=?", (copy,))

    result = sorted(source for source, _ in shown(client))
    expected = ["justjoin", "pracuj"]
    assert result == expected
