"""The best CV for an offer, applying with a CV, and selecting every offer matching the filters."""
from __future__ import annotations

import io
import pytest

from scraper.parsing import models


def upload(client, pid, data: bytes, name: str):
    return client.post(f"/api/cv/{pid}/file", data={"file": (io.BytesIO(data), name)},
                       content_type="multipart/form-data")


@pytest.fixture
def profiles(client):
    client.put("/api/config", json={"cv_profiles": [
        {"id": "data", "name": "Data", "skills": ["SQL", "Power BI"], "roles": ["Data Analyst"], "level": "junior"},
        {"id": "web", "name": "Web", "skills": ["React", "TypeScript"], "roles": ["Frontend Developer"], "level": "junior"},
    ]})
    return ["data", "web"]


def test_offers_have_cv_ranking(client, profiles, seed):
    seed(models.Offer("justjoin", "Junior Data Analyst", "https://j/1", company="A", tags=["SQL", "Power BI"]),
         models.Offer("justjoin", "Frontend Developer", "https://j/2", company="B", tags=["React", "TypeScript"]))
    upload(client, "web", b"React TypeScript", "web.txt")

    offers = {o["company"]: o for o in client.get("/api/offers?status=all").get_json()["offers"]}

    ranking_b = offers["B"]["cv_ranking"]
    result = {
        "order_a": [x["profile"] for x in offers["A"]["cv_ranking"]],
        "order_b": [x["profile"] for x in ranking_b],
        "b_best_scores_higher": ranking_b[0]["score"] > ranking_b[1]["score"],
        "b_has_file": [x["has_file"] for x in ranking_b],
    }
    expected = {
        "order_a": ["data", "web"],
        "order_b": ["web", "data"],
        "b_best_scores_higher": True,
        "b_has_file": [True, False],
    }
    assert result == expected


def test_every_cv_in_the_ranking_lists_the_skills_it_has_and_misses(client, profiles, seed):
    seed(models.Offer("justjoin", "Junior Data Analyst", "https://j/1", company="A", tags=["SQL", "Python"]))

    ranking = client.get("/api/offers?status=all").get_json()["offers"][0]["cv_ranking"]

    result = [(x["profile"], x["matched"], x["missing"]) for x in ranking]
    expected = [("data", ["SQL"], ["Python"]), ("web", [], ["SQL", "Python"])]
    assert result == expected


def test_no_profiles_means_empty_ranking(client, seed):
    client.put("/api/config", json={"cv_profiles": []})  # the default config has sample profiles
    seed(models.Offer("justjoin", "Analyst", "https://j/1"))

    result = client.get("/api/offers?status=all").get_json()["offers"][0]["cv_ranking"]
    expected = []
    assert result == expected


def test_apply_with_cv(client, profiles, seed):
    [uid] = seed(models.Offer("justjoin", "Data Analyst", "https://j/1", company="A"))

    applied = client.patch(f"/api/offers/{uid}", json={"status": "applied", "applied_cv": "data"}).get_json()
    applied_cv = client.get("/api/offers?status=applied").get_json()["offers"][0]["applied_cv"]
    too_long = client.patch(f"/api/offers/{uid}", json={"applied_cv": "x" * 100}).status_code

    result = (applied, applied_cv, too_long)
    expected = ({"ok": True}, "data", 400)
    assert result == expected


def test_export_has_cv_columns(client, profiles, seed):
    from openpyxl import load_workbook
    [uid] = seed(models.Offer("justjoin", "Data Analyst", "https://j/1", company="A", tags=["SQL"]))
    client.patch(f"/api/offers/{uid}", json={"status": "applied", "applied_cv": "data"})

    r = client.get("/api/export.xlsx?status=all")

    ws = load_workbook(io.BytesIO(r.data)).active
    header = [c.value for c in ws[1]]
    row = dict(zip(header, [c.value for c in ws[2]]))
    result = (row["Best CV"].startswith("Data ("), row["CV sent"])
    expected = (True, "Data")
    assert result == expected


def test_uids_returns_all_matching_not_just_one_page(client, seed):
    seed(*[models.Offer("pracuj", f"Analityk {i}", f"https://p/{i}", company=f"Firma {i}") for i in range(30)],
         models.Offer("justjoin", "Python Dev", "https://j/x", company="Inna"))

    page = client.get("/api/offers?status=all&sources=pracuj&limit=10").get_json()
    all_matching = client.get("/api/offers/uids?status=all&sources=pracuj").get_json()

    result = (len(page["offers"]), page["total"], all_matching["total"], len(set(all_matching["uids"])))
    expected = (10, 30, 30, 30)
    assert result == expected


def test_move_all_matching_to_another_section(client, seed):
    seed(*[models.Offer("pracuj", f"Analityk {i}", f"https://p/{i}", company=f"Firma {i}") for i in range(30)],
         models.Offer("justjoin", "Python Dev", "https://j/x", company="Inna"))
    uids = client.get("/api/offers/uids?status=active&sources=pracuj").get_json()["uids"]

    updated = client.post("/api/offers/bulk", json={"uids": uids, "status": "interesting"}).get_json()

    result = (updated,
              client.get("/api/offers?status=interesting").get_json()["total"],
              client.get("/api/offers?status=new").get_json()["total"])
    expected = ({"updated": 30}, 30, 1)
    assert result == expected
