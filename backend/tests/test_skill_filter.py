"""The skills filter of the offer list: at least N of the chosen skills (e.g. 3 of 8)."""
from __future__ import annotations

import pytest

from scraper.offers import skill_filter
from scraper.parsing.models import Offer

EIGHT = "Python,SQL,Docker,Airflow,Spark,dbt,AWS,Kafka"


@pytest.fixture
def skill_offers(seed):
    """Asks for 3 of the eight, for 2 of them, for none."""
    return seed(
        Offer("justjoin", "Data Engineer", "https://j/1", tags=["Python", "SQL", "Docker", "Java"]),
        Offer("justjoin", "Data Analyst", "https://j/2", tags=["SQL", "Excel", "Spark"]),
        Offer("justjoin", "Office Manager", "https://j/3", tags=["Excel"]),
    )


@pytest.mark.parametrize("min_skills, titles", [
    ("3", ["Data Engineer"]),
    ("2", ["Data Analyst", "Data Engineer"]),
    ("1", ["Data Analyst", "Data Engineer"]),
    ("", ["Data Analyst", "Data Engineer"]),
    ("99", []),
])
def test_offers_need_at_least_min_skills_of_the_chosen(client, skill_offers, min_skills, titles):
    response = client.get(f"/api/offers?status=all&skills={EIGHT}&min_skills={min_skills}").get_json()

    result = sorted(o["title"] for o in response["offers"])
    expected = titles
    assert result == expected


def test_min_skills_above_the_number_of_skills_means_all_of_them(client, skill_offers):
    engineer, *_ = skill_offers

    response = client.get("/api/offers?status=all&skills=Python,Docker&min_skills=5").get_json()

    result = [o["uid"] for o in response["offers"]]
    expected = [engineer]
    assert result == expected


def test_every_offer_says_which_chosen_skills_it_asks_for(client, skill_offers):
    engineer, *_ = skill_offers

    offers = client.get(f"/api/offers?status=all&skills={EIGHT}&min_skills=3").get_json()["offers"]

    result = offers[0]["skill_hits"]
    expected = ["Python", "SQL", "Docker"]
    assert result == expected


def test_without_the_filter_there_are_no_skill_hits(client, skill_offers):
    offers = client.get("/api/offers?status=all").get_json()["offers"]

    result = {o["skill_hits"] for o in offers}
    expected = {None}
    assert result == expected


def test_select_all_matching_uses_the_skills_filter(client, skill_offers):
    engineer, analyst, _ = skill_offers

    result = client.get(f"/api/offers/uids?status=all&skills={EIGHT}&min_skills=2").get_json()["total"]

    expected = 2
    assert result == expected


def test_paging_counts_only_the_offers_with_enough_skills(client, skill_offers):
    response = client.get(f"/api/offers?status=all&skills={EIGHT}&min_skills=2&limit=1&offset=1").get_json()

    result = (response["total"], len(response["offers"]))
    expected = (2, 1)
    assert result == expected


def test_chosen_skills_use_dictionary_names_without_repeats():
    result = skill_filter.wanted(["reactjs", "React", " SQL ", "", "my own skill"])

    expected = ["React", "SQL", "my own skill"]
    assert result == expected


@pytest.mark.parametrize("min_skills, chosen, expected", [
    (0, ["a", "b"], 1), (3, ["a", "b"], 2), (2, ["a", "b", "c"], 2),
])
def test_needed_is_between_one_and_all(min_skills, chosen, expected):
    result = skill_filter.needed(min_skills, chosen)

    assert result == expected


def test_meta_offers_the_cv_skills_as_quick_picks(client):
    client.put("/api/config", json={"cv_profiles": [
        {"id": "a", "name": "A", "skills": ["Python", "SQL"]},
        {"id": "b", "name": "B", "skills": ["sql", "React"]},
    ]})

    result = client.get("/api/meta").get_json()["skill_options"]

    expected = ["Python", "SQL", "React"]
    assert result == expected
