"""My job requirements: normalizing, checking offers (badge only), Markdown for AI agents, API."""
from __future__ import annotations

from conftest import USER

import pytest

from scraper.settings import settings_store
from scraper.parsing import models
from scraper.offers import requirements, requirements_markdown


def req(**kw) -> dict:
    return requirements.normalize(kw)


def offer(**kw) -> dict:
    """An offer row as the API sees it (contract / tags packed like in the database)."""
    base = {"title": "Analyst", "contract": "", "remote": 0, "abroad": 0, "work_mode": "", "tags": "",
            "page_skills": "", "salary_month_min": None, "salary_month_max": None, "salary_currency": "",
            "travel_km": None, "travel_min": None}
    return {**base, **kw}


# ------------------------------------------------------------------ normalize
def test_normalize_fills_every_field_and_drops_unknown_values():
    result = requirements.normalize({"min_salary_uop": "9000.5", "max_km": -3, "contracts": ["b2b", "xxx", "uop"],
                                     "work_modes": ["office", "moon"], "avoid_skills": [" PHP ", "", "PHP"],
                                     "notes": "  no night shifts  ", "unknown": 1})
    expected = {"min_salary_uop": 9000, "min_salary_b2b": None, "desired_salary": None,
                "contracts": ["uop", "b2b"], "work_modes": ["office"], "max_km": None, "max_minutes": None,
                "avoid_skills": ["PHP"], "want_skills": [], "benefits": [], "start": "", "languages": "",
                "notes": "no night shifts"}
    assert result == expected


def test_normalize_of_garbage_is_empty_requirements():
    result = requirements.normalize("nonsense")
    expected = requirements.normalize({})
    assert result == expected


# ------------------------------------------------------------------ check
def test_no_requirements_means_no_issues():
    result = requirements.check(offer(contract=",b2b,", salary_month_max=1000, travel_km=500), req())
    expected = []
    assert result == expected


@pytest.mark.parametrize("o,expected", [
    (offer(contract=",uop,", salary_month_max=7000, salary_currency="PLN"),
     ["salary up to 7,000 PLN – below your minimum 8,000 PLN"]),
    (offer(contract=",uop,", salary_month_max=9000, salary_currency="PLN"), []),
    (offer(contract=",b2b,", salary_month_max=12000, salary_currency="PLN"),
     ["salary up to 12,000 PLN – below your minimum 15,000 PLN"]),
    # unknown contract -> the lower minimum is enough
    (offer(salary_month_max=9000, salary_currency="PLN"), []),
    # no salary / another currency -> unknown, not a mismatch
    (offer(contract=",uop,"), []),
    (offer(contract=",uop,", salary_month_max=2000, salary_currency="EUR"), []),
], ids=["uop-below", "uop-ok", "b2b-below", "contract-unknown", "no-salary", "eur"])
def test_salary_is_checked_against_the_minimum_for_the_offer_contract(o, expected):
    result = requirements.check(o, req(min_salary_uop=8000, min_salary_b2b=15000))
    assert result == expected


@pytest.mark.parametrize("contract,expected", [
    (",b2b,", ["contract: B2B – not accepted"]),
    (",uop,b2b,", []),
    ("", []),
])
def test_contract_must_include_an_accepted_one(contract, expected):
    result = requirements.check(offer(contract=contract), req(contracts=["uop"]))
    assert result == expected


@pytest.mark.parametrize("o,expected", [
    (offer(work_mode="office"), ["work mode: on-site – not accepted"]),
    (offer(work_mode="hybrid"), []),
    (offer(remote=1, work_mode="remote"), []),
    (offer(work_mode=""), []),
])
def test_work_mode_must_be_accepted(o, expected):
    result = requirements.check(o, req(work_modes=["remote", "hybrid"]))
    assert result == expected


@pytest.mark.parametrize("o,expected", [
    (offer(travel_km=120.4, travel_min=95), ["dojazd: 120 km > 80 km, 95 min > 60 min"]),
    (offer(travel_km=90, travel_min=50), ["dojazd: 90 km > 80 km"]),
    (offer(travel_km=40, travel_min=35), []),
    (offer(travel_km=300, travel_min=200, remote=1), []),  # fully remote – commute does not matter
    (offer(), []),
])
def test_commute_limits(o, expected):
    result = requirements.check(o, req(max_km=80, max_minutes=60))
    assert result == expected


def test_avoided_technologies_are_found_in_tags_and_offer_page():
    o = offer(tags="PHP, SQL", page_skills="Python, WordPress")

    result = requirements.check(o, req(avoid_skills=["wordpress", "php", "Java"]))

    expected = ["technologies you avoid: wordpress, php"]
    assert result == expected


# ------------------------------------------------------------------ Markdown
def test_markdown_lists_hard_requirements_preferences_and_notes():
    r = req(min_salary_uop=9000, contracts=["uop", "zlecenie"], work_modes=["remote"], max_km=50,
            want_skills=["Python", "SQL"], notes="Bez pracy w nocy.")

    wanted = ["# My job requirements", "- **Minimum salary – UoP (gross / month):** 9,000 PLN",
              "- **Accepted contracts:** UoP, Mandate", "- **Accepted work modes:** remote",
              "- **Maximum commute by car:** 50 km", "- **Technologies I want to work with:** Python, SQL",
              "## Notes (in the user's own words)", "Bez pracy w nocy."]

    lines = requirements_markdown.to_markdown(r).splitlines()

    result = [line for line in wanted if line not in lines]  # lines missing from the Markdown
    expected = []
    assert result == expected


def test_markdown_of_empty_requirements_says_none_set():
    result = requirements_markdown.to_markdown(req()).count("- (none set)")
    expected = 2
    assert result == expected


# ------------------------------------------------------------------ API
def test_saving_requirements_writes_the_markdown_file_and_keeps_other_settings(client, isolated_storage):
    before = settings_store.load(USER)["keywords"]

    saved = client.put("/api/config", json={"requirements": {"min_salary_b2b": 15000, "contracts": ["b2b"]}})

    result = {
        "status": saved.status_code,
        "saved": {k: saved.get_json()["requirements"][k] for k in ("min_salary_b2b", "contracts")},
        "keywords_kept": settings_store.load(USER)["keywords"] == before,
        "file_has_salary": "15,000 PLN" in (isolated_storage / "requirements.md").read_text(encoding="utf-8"),
    }
    expected = {"status": 200, "saved": {"min_salary_b2b": 15000, "contracts": ["b2b"]},
                "keywords_kept": True, "file_has_salary": True}
    assert result == expected


def test_saving_other_settings_does_not_write_the_markdown_file(client, isolated_storage):
    client.put("/api/config", json={"max_pages": 3})

    result = (isolated_storage / "requirements.md").exists()
    expected = False
    assert result == expected


def test_get_config_always_has_complete_requirements(client):
    result = client.get("/api/config").get_json()["requirements"]
    expected = requirements.normalize({})
    assert result == expected


def test_requirements_markdown_endpoint(client):
    client.put("/api/config", json={"requirements": {"languages": "angielski B2"}})

    r = client.get("/api/requirements.md")

    result = (r.status_code, r.mimetype, "- **Languages:** angielski B2" in r.get_data(as_text=True))
    expected = (200, "text/markdown", True)
    assert result == expected


def test_offers_carry_requirement_issues(client, seed):
    seed(models.Offer("pracuj", "Analityk", "https://p/1", contracts=["b2b"]),
         models.Offer("pracuj", "Analityk danych", "https://p/2", contracts=["uop"]))
    client.put("/api/config", json={"requirements": {"contracts": ["uop"]}})

    offers = client.get("/api/offers?status=all").get_json()["offers"]

    result = {o["url"]: o["req_issues"] for o in offers}
    expected = {"https://p/1": ["contract: B2B – not accepted"], "https://p/2": []}
    assert result == expected
