"""API tests of the settings, CV matching and the panel language (Flask test client, no internet)."""
from __future__ import annotations

import json
import pytest

from scraper.settings import config


def offers(client, **params):
    r = client.get("/api/offers", query_string={"status": "all", **params})
    assert r.status_code == 200
    data = r.get_json()
    return data, {o["company"] for o in data["offers"]}


def test_config_defaults(client):
    cfg = client.get("/api/config").get_json()

    result = (cfg["max_pages"] >= 1, "justjoin" in cfg["sources"])
    expected = (True, True)
    assert result == expected


def test_config_roundtrip(client):
    r = client.put("/api/config", json={
        "keywords": [" SQL ", "", "Python|Py"], "max_pages": "3", "headless": False,
        "my_voivodeships": ["lodzkie", "nie-ma-takiego"],
        "alive_check": {"after_scrape": False, "hours": 0},
        "sources": {"olx": {"enabled": False, "name": "zmieniona nazwa"}, "nieznany": {"enabled": True}},
        "cv_profiles": [{"name": "Data", "skills": ["SQL"], "roles": ["Data Engineer"], "years": 1, "level": "junior"}],
    })

    saved = client.get("/api/config").get_json()
    result = {
        "status_code": r.status_code,
        "keywords": saved["keywords"],
        "max_pages": saved["max_pages"],
        "headless": saved["headless"],
        "my_voivodeships": saved["my_voivodeships"],  # unknown voivodeships dropped
        "after_scrape": saved["alive_check"]["after_scrape"],
        "hours": saved["alive_check"]["hours"],  # at least 1 hour
        "max_per_run_kept": saved["alive_check"]["max_per_run"] > 0,  # other alive_check fields stay
        "olx_enabled": saved["sources"]["olx"]["enabled"],
        "olx_renamed": saved["sources"]["olx"]["name"] == "zmieniona nazwa",  # board names cannot change via API
        "unknown_source_saved": "nieznany" in saved["sources"],
        "cv_name": saved["cv_profiles"][0]["name"],
        "cv_has_id": bool(saved["cv_profiles"][0]["id"]),
        "file_written": config.USER_PATH.exists(),  # saved to the (temporary) config.json
    }
    expected = {
        "status_code": 200,
        "keywords": ["SQL", "Python|Py"],
        "max_pages": 3,
        "headless": False,
        "my_voivodeships": ["lodzkie"],
        "after_scrape": False,
        "hours": 1,
        "max_per_run_kept": True,
        "olx_enabled": False,
        "olx_renamed": False,
        "unknown_source_saved": False,
        "cv_name": "Data",
        "cv_has_id": True,
        "file_written": True,
    }
    assert result == expected


def test_cv_extract(client):
    r = client.post("/api/cv/extract", json={"text": "Pracowałem z Python, SQL i Power BI przez 3 lata."})

    result = {"python", "sql"} <= {s.lower() for s in r.get_json()["skills"]}
    expected = True
    assert result == expected


def test_fit_scores_with_cv_profile(client, sample_offers):
    client.put("/api/config", json={"cv_profiles": [
        {"name": "Data", "skills": ["SQL"], "roles": ["Data Analyst"], "years": 1, "level": "junior"}]})

    data, _ = offers(client, cv="best", sort="fit")

    scores = [o["fit"]["score"] for o in data["offers"]]
    result = {
        "sorted_desc": scores == sorted(scores, reverse=True),
        "in_range": all(0 <= s <= 100 for s in scores),
        # Data Analyst with SQL should be the best match
        "best": data["offers"][0]["company"],
    }
    expected = {"sorted_desc": True, "in_range": True, "best": "Gamma"}
    assert result == expected


@pytest.mark.parametrize("params", [{"sort": "fit"}, {"min_fit": "10"}, {"sort": "fit", "min_fit": "10"}])
def test_fit_sort_and_minimum_work_for_an_offer_with_a_working_time(client, seed, params):
    """Regression: scoring the whole list and then the page unpacked `employment` twice -> 500."""
    from scraper.parsing.models import Offer
    seed(Offer("pracuj", "Data Analyst", "https://p/9", company="Delta", tags=["SQL"], employment=["full"]))
    client.put("/api/config", json={"cv_profiles": [
        {"name": "Data", "skills": ["SQL"], "roles": ["Data Analyst"], "years": 1, "level": "junior"}]})

    r = client.get("/api/offers", query_string={"status": "all", "cv": "best", **params})

    result = (r.status_code, [o["employment"] for o in r.get_json()["offers"]])
    expected = (200, [["full"]])
    assert result == expected


@pytest.mark.parametrize("sent, expected", [("pl", "pl"), ("de", "en"), (None, "en")])
def test_the_panel_language_is_saved_per_account_and_only_en_or_pl(client, sent, expected):
    client.put("/api/config", json={"ui_language": "en"})

    client.put("/api/config", json={"ui_language": sent})
    result = client.get("/api/config").get_json()["ui_language"]

    assert result == expected


def test_fresh_install_keyword_edit_is_not_reverted(client):
    """Regression: without config.json the first phrase edit must not be reverted by a migration."""
    client.put("/api/config", json={"keywords": ["SQL"]})

    first = client.get("/api/config").get_json()["keywords"]
    second = client.get("/api/config").get_json()["keywords"]  # also on the next read

    result = (first, second)
    expected = (["SQL"], ["SQL"])
    assert result == expected


def test_old_config_still_migrated_once(client):
    """An existing config.json without the migration marker still gets the new phrases (once)."""
    config.USER_PATH.write_text(json.dumps({"keywords": ["SQL"]}), encoding="utf-8")

    migrated = client.get("/api/config").get_json()["keywords"]
    client.put("/api/config", json={"keywords": ["SQL"]})
    after_edit = client.get("/api/config").get_json()["keywords"]

    result = (migrated[0], any(k.startswith("Data Engineer") for k in migrated), after_edit)
    expected = ("SQL", True, ["SQL"])
    assert result == expected
