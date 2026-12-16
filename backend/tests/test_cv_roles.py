"""Job titles of CV profiles: cleaned and validated by the backend, offered as checkboxes."""
from __future__ import annotations

from scraper.cv import fit, roles


def test_titles_are_tidied_and_repeats_dropped():
    raw = ["  Data   Engineer, ", "data engineer", "- Analityk Danych", "analityk danych", "", None, 42]

    result = roles.normalize_roles(raw)

    expected = ["Data Engineer", "Analityk Danych", "42"]
    assert result == expected


def test_titles_are_cut_and_limited():
    raw = ["x" * 200] + [f"Role {n}" for n in range(100)]

    titles = roles.normalize_roles(raw)

    result = (len(titles), len(titles[0]))
    expected = (roles.MAX_ROLES, roles.MAX_ROLE_LENGTH)
    assert result == expected


def test_titles_that_are_not_a_list_become_an_empty_list():
    result = roles.normalize_roles("Data Engineer")

    expected = []
    assert result == expected


def test_cv_profiles_keep_tidy_titles():
    result = fit.normalize_profiles([{"id": "a", "name": "A", "roles": ["Frontend ", "frontend", "React|"]}])[0]["roles"]

    expected = ["Frontend", "React"]
    assert result == expected


def test_options_are_the_phrases_then_the_profile_titles_without_repeats():
    keywords = ["Data Engineer|Inżynier danych", "Frontend|Front-end"]
    profiles = [{"roles": ["frontend", "Web Developer"]}]

    result = roles.role_options(keywords, profiles)

    expected = ["Data Engineer", "Frontend", "Web Developer"]
    assert result == expected


def test_the_roles_endpoint_lists_options_and_limits(client):
    client.put("/api/config", json={"keywords": ["Data Engineer|DE"], "cv_profiles": [
        {"id": "a", "name": "A", "roles": ["BI Developer"]}]})

    result = client.get("/api/cv/roles").get_json()

    expected = {"roles": ["Data Engineer", "BI Developer"], "max_roles": roles.MAX_ROLES,
                "max_length": roles.MAX_ROLE_LENGTH}
    assert result == expected


def test_saved_profiles_get_tidy_titles(client):
    saved = client.put("/api/config", json={"cv_profiles": [
        {"id": "a", "name": "A", "roles": [" Data  Analyst ", "data analyst"]}]}).get_json()

    result = saved["cv_profiles"][0]["roles"]

    expected = ["Data Analyst"]
    assert result == expected
