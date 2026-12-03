"""Skill gap report: counting offer skills vs the CV profiles, API filters."""
from __future__ import annotations

from scraper import config, market, models

PROFILES = [{"id": "data", "name": "Data", "skills": ["SQL", "Python"], "roles": [], "years": 1, "level": "junior"},
            {"id": "web", "name": "Web", "skills": ["React"], "roles": [], "years": 1, "level": "junior"}]


def offer(**kw) -> dict:
    return {"title": "Analyst", "tags": "", "page_skills": "", **kw}


def save_profiles() -> None:
    cfg = config.load()
    cfg["cv_profiles"] = PROFILES
    config.save(cfg)


def test_skills_are_counted_once_per_offer_and_compared_with_the_cv():
    offers = [offer(tags="SQL, Docker", page_skills="Docker, SQL"), offer(tags="Docker"), offer(tags="React")]

    result = market.skill_gaps(offers, PROFILES[:1])
    expected = {"offers": 3, "skills": [
        {"skill": "Docker", "count": 2, "share": 67, "in_cv": False},
        {"skill": "React", "count": 1, "share": 33, "in_cv": False},
        {"skill": "SQL", "count": 1, "share": 33, "in_cv": True},
    ]}
    assert result == expected


def test_no_offers_gives_an_empty_report():
    result = market.skill_gaps([], PROFILES)
    expected = {"offers": 0, "skills": []}
    assert result == expected


def test_profiles_to_compare_picks_one_or_all():
    result = ([p["id"] for p in market.profiles_to_compare(PROFILES, "web")],
              [p["id"] for p in market.profiles_to_compare(PROFILES, "")],
              [p["id"] for p in market.profiles_to_compare(PROFILES, "unknown")])
    expected = (["web"], ["data", "web"], ["data", "web"])
    assert result == expected


def test_api_counts_active_offers_and_compares_with_the_chosen_profile(client, seed):
    save_profiles()
    kept, rejected = seed(models.Offer("justjoin", "Frontend Developer", "https://j/1", tags=["React", "Docker"]),
                          models.Offer("justjoin", "Java Developer", "https://j/2", tags=["Java"]))
    client.patch(f"/api/offers/{rejected}", json={"status": "rejected"})

    report = client.get("/api/market/skills?cv=data").get_json()

    result = (report["offers"], {s["skill"]: s["in_cv"] for s in report["skills"]})
    expected = (1, {"React": False, "Docker": False})
    assert result == expected


def test_api_filters_by_phrase(client, seed):
    seed(models.Offer("justjoin", "Data Analyst", "https://j/1", tags=["SQL"], keywords=["SQL"]),
         models.Offer("justjoin", "Frontend Developer", "https://j/2", tags=["React"], keywords=["React"]))

    report = client.get("/api/market/skills?keyword=React").get_json()

    result = [s["skill"] for s in report["skills"]]
    expected = ["React"]
    assert result == expected
