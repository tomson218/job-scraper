"""API tests (Flask test client) – no internet and no real scraping."""
from __future__ import annotations

import csv
import io
import json

import pytest
from openpyxl import load_workbook

from scraper.settings import config


# ------------------------------------------------------------------ basics

def test_health(client):
    r = client.get("/api/health")

    result = (r.status_code, r.get_json())
    expected = (200, {"ok": True, "cache": "off"})
    assert result == expected


def test_unknown_api_route_is_404_not_spa(client):
    result = client.get("/api/does-not-exist").status_code
    expected = 404
    assert result == expected


def test_meta_on_empty_db(client):
    m = client.get("/api/meta").get_json()

    result = {
        "total": m["stats"]["total"],
        "has_main_sources": {s["key"] for s in m["sources"]} >= {"justjoin", "pracuj", "nofluffjobs"},
        "has_swietokrzyskie": ["swietokrzyskie", "świętokrzyskie"] in m["voivodeships"],
        "has_keywords": bool(m["keywords"]),
        # meta holds only phrase labels, not their variants
        "keywords_with_variants": [k for k in m["keywords"] if "|" in k],
    }
    expected = {
        "total": 0,
        "has_main_sources": True,
        "has_swietokrzyskie": True,
        "has_keywords": True,
        "keywords_with_variants": [],
    }
    assert result == expected


def test_meta_counts(client, sample_offers):
    st = client.get("/api/meta").get_json()["stats"]

    result = (st["total"], st["by_source"], st["by_voivodeship"].get("swietokrzyskie"))
    expected = (3, {"pracuj": 1, "justjoin": 1, "nofluffjobs": 1}, 1)
    assert result == expected


# ------------------------------------------------------------------ offer list

def offers(client, **params):
    r = client.get("/api/offers", query_string={"status": "all", **params})
    assert r.status_code == 200
    data = r.get_json()
    return data, {o["company"] for o in data["offers"]}


def test_list_all(client, sample_offers):
    data, companies = offers(client)
    o = data["offers"][0]

    result = {
        "total": data["total"],
        "companies": companies,
        "has_required_fields": {"uid", "title", "url", "contracts", "voivodeships", "fit"} <= o.keys(),
        "contracts_is_list": isinstance(o["contracts"], list),
        "fit": o["fit"],
    }
    expected = {
        "total": 3,
        "companies": {"Alfa", "Beta", "Gamma"},
        "has_required_fields": True,
        "contracts_is_list": True,
        "fit": None,
    }
    assert result == expected


@pytest.mark.parametrize("params, expected", [
    ({"q": "python"}, {"Beta"}),
    ({"sources": "pracuj,nofluffjobs"}, {"Alfa", "Gamma"}),
    ({"remote": "1"}, {"Gamma"}),
    ({"salary": "1"}, {"Gamma"}),
    ({"contracts": "uop"}, {"Alfa", "Gamma"}),
    ({"nob2b": "1"}, {"Alfa", "Gamma"}),
    ({"voi": "swietokrzyskie"}, {"Alfa"}),
    ({"voi": "swietokrzyskie", "voi_remote": "1"}, {"Alfa", "Gamma"}),
    ({"max_level": "1", "level_unknown": "0"}, {"Alfa"}),
])
def test_list_filters(client, sample_offers, params, expected):
    result = offers(client, **params)[1]

    assert result == expected


def test_list_pagination(client, sample_offers):
    first, _ = offers(client, limit=2, offset=0, sort="company")
    second, _ = offers(client, limit=2, offset=2, sort="company")

    result = (first["total"], second["total"], [o["company"] for o in first["offers"] + second["offers"]])
    expected = (3, 3, ["Alfa", "Beta", "Gamma"])
    assert result == expected


def test_list_limit_is_capped(client, sample_offers):
    """Does not blow up; the limit is capped at 1000."""
    data, _ = offers(client, limit=999999)

    result = data["total"]
    expected = 3
    assert result == expected


def test_fresh_tab_respects_seen(client, sample_offers):
    before = offers(client, status="fresh")[0]["total"]

    seen_status = client.post("/api/seen").status_code

    result = (before, seen_status, offers(client, status="fresh")[0]["total"])
    expected = (3, 200, 0)
    assert result == expected


# ------------------------------------------------------------------ changing offers

def test_patch_status_star_note(client, sample_offers):
    uid = sample_offers[0]

    r = client.patch(f"/api/offers/{uid}", json={"status": "applied", "starred": 1, "note": "CV wysłane"})

    data, companies = offers(client, status="applied")
    result = {
        "status_code": r.status_code,
        "ok": r.get_json()["ok"],
        "applied": companies,
        "starred": data["offers"][0]["starred"],
        "note": data["offers"][0]["note"],
        "starred_tab": offers(client, status="starred")[1],
    }
    expected = {
        "status_code": 200,
        "ok": True,
        "applied": {"Alfa"},
        "starred": 1,
        "note": "CV wysłane",
        "starred_tab": {"Alfa"},
    }
    assert result == expected


def test_patch_rejects_unknown_status(client, sample_offers):
    r = client.patch(f"/api/offers/{sample_offers[0]}", json={"status": "deleted"})

    result = (r.status_code, "status" in r.get_json()["error"])
    expected = (400, True)
    assert result == expected


def test_rejected_offers_leave_active_tab(client, sample_offers):
    client.patch(f"/api/offers/{sample_offers[1]}", json={"status": "rejected"})

    result = offers(client, status="active")[1]
    expected = {"Alfa", "Gamma"}
    assert result == expected


def test_bulk_update(client, sample_offers):
    hidden = client.post("/api/offers/bulk", json={"uids": sample_offers[:2], "status": "hidden"}).get_json()
    hidden_companies = offers(client, status="hidden")[1]
    starred = client.post("/api/offers/bulk", json={"uids": sample_offers, "starred": True}).get_json()

    result = (hidden, hidden_companies, starred)
    expected = ({"updated": 2}, {"Alfa", "Beta"}, {"updated": 3})
    assert result == expected


@pytest.mark.parametrize("body", [{"uids": ["x"]}, {"uids": ["x"], "status": "nope"}])
def test_bulk_validation(client, body):
    r = client.post("/api/offers/bulk", json=body)

    result = (r.status_code, bool(r.get_json()["error"]))
    expected = (400, True)
    assert result == expected


# ------------------------------------------------------------------ settings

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


# ------------------------------------------------------------------ export and background jobs

def test_export_xlsx(client, sample_offers):
    r = client.get("/api/export.xlsx", query_string={"status": "all", "sort": "company"})

    ws = load_workbook(io.BytesIO(r.data)).active
    result = {
        "status_code": r.status_code,
        "is_xlsx": r.mimetype.endswith("spreadsheetml.sheet"),
        "header": ws.cell(1, 1).value,
        "companies": [ws.cell(i, 2).value for i in range(2, 5)],
        "link": ws.cell(2, ws.max_column).hyperlink.target,
    }
    expected = {
        "status_code": 200,
        "is_xlsx": True,
        "header": "Job title",
        "companies": ["Alfa", "Beta", "Gamma"],
        "link": "https://p/1",
    }
    assert result == expected


@pytest.mark.parametrize("sent, expected", [("pl", "pl"), ("de", "en"), (None, "en")])
def test_the_panel_language_is_saved_per_account_and_only_en_or_pl(client, sent, expected):
    client.put("/api/config", json={"ui_language": "en"})

    client.put("/api/config", json={"ui_language": sent})
    result = client.get("/api/config").get_json()["ui_language"]

    assert result == expected


def _csv_rows(data: bytes) -> list[list[str]]:
    return list(csv.reader(io.StringIO(data.decode("utf-8-sig"))))


def test_export_csv_has_the_excel_columns_and_follows_the_filters(client, sample_offers):
    r = client.get("/api/export.csv", query_string={"status": "all", "sort": "company"})

    rows = _csv_rows(r.data)
    result = {
        "status_code": r.status_code,
        "mimetype": r.mimetype,
        "file": r.headers["Content-Disposition"],
        "starts_with_bom": r.data.startswith(b"\xef\xbb\xbf"),
        "header": rows[0][:3],
        "companies": [row[1] for row in rows[1:]],
        "link": rows[1][-1],
    }
    expected = {
        "status_code": 200,
        "mimetype": "text/csv",
        "file": "attachment; filename=job_offers.csv",
        "starts_with_bom": True,
        "header": ["Job title", "Company", "Location"],
        "companies": ["Alfa", "Beta", "Gamma"],
        "link": "https://p/1",
    }
    assert result == expected


def test_export_csv_makes_formula_like_text_inert_and_keeps_polish_letters(client, sample_offers):
    client.patch(f"/api/offers/{sample_offers[0]}", json={"note": '=HYPERLINK("http://evil","Zażółć")'})

    rows = _csv_rows(client.get("/api/export.csv", query_string={"status": "all", "sort": "company"}).data)
    note = rows[1][rows[0].index("Note")]

    result = note
    expected = '\'=HYPERLINK("http://evil","Zażółć")'
    assert result == expected


def test_scrape_endpoints_do_not_scrape_in_tests(client, monkeypatch):
    """Endpoints only delegate to RUNNER – it is replaced so nothing goes online."""
    from scraper.jobs.runner import RUNNER
    calls = []
    monkeypatch.setattr(RUNNER, "start", lambda only=None: calls.append(("scrape", only)) or True)
    monkeypatch.setattr(RUNNER, "start_alive", lambda uids=None: calls.append(("alive", uids)) or True)
    monkeypatch.setattr(RUNNER, "stop", lambda: calls.append(("stop", None)))

    scrape = client.post("/api/scrape", json={"only": ["justjoin"]}).get_json()["started"]
    alive = client.post("/api/alive", json={"uids": ["a", "b"]}).get_json()["started"]
    stop = client.post("/api/scrape/stop").get_json()
    status = client.get("/api/scrape/status").get_json()

    result = {
        "scrape": scrape,
        "alive": alive,
        "stop": stop,
        "calls": calls,
        "status_has_fields": {"running", "log", "done", "total"} <= status.keys(),
    }
    expected = {
        "scrape": True,
        "alive": True,
        "stop": {"stopping": True},
        "calls": [("scrape", ["justjoin"]), ("alive", ["a", "b"]), ("stop", None)],
        "status_has_fields": True,
    }
    assert result == expected


def test_frontend_route_without_build(client):
    r = client.get("/some/spa/route")  # the `app` fixture points to a non-existent frontend/dist

    result = (r.status_code, "npm run build" in r.get_data(as_text=True))
    expected = (503, True)
    assert result == expected


def test_frontend_spa_fallback(app, client, tmp_path):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<div id=root></div>", encoding="utf-8")
    (dist / "assets" / "a.js").write_text("console.log(1)", encoding="utf-8")
    app.config["FRONTEND_DIST"] = dist

    with client.get("/assets/a.js") as r:  # files are streamed – close the response
        asset = r.get_data(as_text=True)
    with client.get("/any/route") as r:
        page = r.get_data(as_text=True)

    result = (asset, "id=root" in page)
    expected = ("console.log(1)", True)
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
