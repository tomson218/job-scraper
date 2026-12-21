"""API tests (Flask test client) – basics, export, background jobs and the frontend; no internet and no real scraping."""
from __future__ import annotations

import csv
import io
from openpyxl import load_workbook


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


def offers(client, **params):
    r = client.get("/api/offers", query_string={"status": "all", **params})
    assert r.status_code == 200
    data = r.get_json()
    return data, {o["company"] for o in data["offers"]}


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
