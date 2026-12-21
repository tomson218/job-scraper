"""Roles and skills picked in Settings → Search: searched in English and Polish, saved as keys, shown in /api/meta."""
from __future__ import annotations

import pytest

from scraper.parsing import categories, role_names
from scraper.settings import search_phrases


def test_a_picked_role_is_searched_in_english_and_in_polish():
    result = search_phrases.role_phrases("data.analyst")

    expected = ["Data Analyst|Analityk danych|Analityczka danych", "Analityk danych|Data Analyst|Analityczka danych"]
    assert result == expected


def test_a_picked_category_also_matches_the_titles_of_its_subcategories():
    english, _polish = search_phrases.role_phrases("data")

    result = {"searched": english.split("|")[0], "matches_analyst": "Analityk danych" in english.split("|")}
    expected = {"searched": "Data Specialist", "matches_analyst": True}
    assert result == expected


def test_a_picked_skill_matches_its_spellings_but_not_the_tag_only_ones():
    result = (search_phrases.skill_phrase("React"), search_phrases.skill_phrase("Node.js"))

    expected = ("React|react.js|reactjs", "Node.js|nodejs")
    assert result == expected


def test_own_phrases_come_first_and_a_pick_searched_the_same_way_is_left_out():
    cfg = {"keywords": ["SQL", "data analyst|DA"], "search_roles": ["data.analyst"], "search_skills": ["SQL"]}

    result = search_phrases.phrases(cfg)

    expected = ["SQL", "data analyst|DA", "Analityk danych|Data Analyst|Analityczka danych"]
    assert result == expected


@pytest.mark.parametrize("key", list(role_names.ROLE_NAMES))
def test_every_title_of_a_role_puts_an_offer_into_that_role(key):
    category, subcategory = key.split(".")[0], key if "." in key else None

    result = {t for t in role_names.all_titles(key)
              if categories.classify(t)[0] != category or (subcategory and categories.classify(t)[1] != subcategory)}
    expected = set()
    assert result == expected


def test_every_category_and_subcategory_has_titles_in_both_languages():
    keys = [k for c in categories.tree()[:-1] for k in (c["key"], *(s["key"] for s in c["subcategories"]))]

    result = [k for k in keys if not (role_names.english(k) and role_names.polish(k))]
    expected = []
    assert result == expected


def test_settings_keep_only_known_roles_and_skills(client):
    body = {"search_roles": ["data.analyst", "data.analyst", "other", "nope"], "search_skills": ["React", "Cobol++"]}

    saved = client.put("/api/config", json=body).get_json()

    result = (saved["search_roles"], saved["search_skills"])
    expected = (["data.analyst"], ["React"])
    assert result == expected


def test_meta_lists_the_picked_phrases_the_skills_and_the_role_titles(client):
    client.put("/api/config", json={"keywords": ["SQL"], "search_roles": ["data.analyst"], "search_skills": []})

    meta = client.get("/api/meta").get_json()

    data = next(c for c in meta["categories"] if c["key"] == "data")
    analyst = next(s for s in data["subcategories"] if s["key"] == "data.analyst")
    result = {"keywords": meta["keywords"][:3], "has_react": "React" in meta["skill_names"], "titles": analyst["titles"]}
    expected = {"keywords": ["SQL", "Data Analyst", "Analityk danych"], "has_react": True,
                "titles": ["Data Analyst", "Analityk danych", "Analityczka danych"]}
    assert result == expected
