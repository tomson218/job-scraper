"""Testy API (Flask test client) – bez internetu i bez prawdziwego pobierania."""
from __future__ import annotations

import io

import pytest
from openpyxl import load_workbook

from scraper import config


# ------------------------------------------------------------------ podstawy

def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200 and r.get_json() == {"ok": True}


def test_unknown_api_route_is_404_not_spa(client):
    assert client.get("/api/does-not-exist").status_code == 404


def test_meta_on_empty_db(client):
    m = client.get("/api/meta").get_json()
    assert m["stats"]["total"] == 0
    assert {s["key"] for s in m["sources"]} >= {"justjoin", "pracuj", "nofluffjobs"}
    assert ["swietokrzyskie", "świętokrzyskie"] in m["voivodeships"]
    assert m["keywords"] and all("|" not in k for k in m["keywords"]), "w meta tylko etykiety fraz"


def test_meta_counts(client, sample_offers):
    st = client.get("/api/meta").get_json()["stats"]
    assert st["total"] == 3
    assert st["by_source"] == {"pracuj": 1, "justjoin": 1, "nofluffjobs": 1}
    assert st["by_voivodeship"].get("swietokrzyskie") == 1


# ------------------------------------------------------------------ lista ofert

def offers(client, **params):
    r = client.get("/api/offers", query_string={"status": "all", **params})
    assert r.status_code == 200
    data = r.get_json()
    return data, {o["company"] for o in data["offers"]}


def test_list_all(client, sample_offers):
    data, companies = offers(client)
    assert data["total"] == 3 and companies == {"Alfa", "Beta", "Gamma"}
    o = data["offers"][0]
    assert {"uid", "title", "url", "contracts", "voivodeships", "fit"} <= o.keys()
    assert isinstance(o["contracts"], list) and o["fit"] is None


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
    assert offers(client, **params)[1] == expected


def test_list_pagination(client, sample_offers):
    first, _ = offers(client, limit=2, offset=0, sort="company")
    second, _ = offers(client, limit=2, offset=2, sort="company")
    assert first["total"] == second["total"] == 3
    assert [o["company"] for o in first["offers"] + second["offers"]] == ["Alfa", "Beta", "Gamma"]


def test_list_limit_is_capped(client, sample_offers):
    data, _ = offers(client, limit=999999)
    assert data["total"] == 3  # nie wybucha, limit przycięty do 1000


def test_fresh_tab_respects_seen(client, sample_offers):
    assert offers(client, status="fresh")[0]["total"] == 3
    assert client.post("/api/seen").status_code == 200
    assert offers(client, status="fresh")[0]["total"] == 0


# ------------------------------------------------------------------ zmiany ofert

def test_patch_status_star_note(client, sample_offers):
    uid = sample_offers[0]
    r = client.patch(f"/api/offers/{uid}", json={"status": "applied", "starred": 1, "note": "CV wysłane"})
    assert r.status_code == 200 and r.get_json()["ok"] is True
    data, companies = offers(client, status="applied")
    assert companies == {"Alfa"}
    assert data["offers"][0]["starred"] == 1 and data["offers"][0]["note"] == "CV wysłane"
    assert offers(client, status="starred")[1] == {"Alfa"}


def test_patch_rejects_unknown_status(client, sample_offers):
    r = client.patch(f"/api/offers/{sample_offers[0]}", json={"status": "deleted"})
    assert r.status_code == 400 and "status" in r.get_json()["error"]


def test_rejected_offers_leave_active_tab(client, sample_offers):
    client.patch(f"/api/offers/{sample_offers[1]}", json={"status": "rejected"})
    assert offers(client, status="active")[1] == {"Alfa", "Gamma"}


def test_bulk_update(client, sample_offers):
    r = client.post("/api/offers/bulk", json={"uids": sample_offers[:2], "status": "hidden"})
    assert r.get_json() == {"updated": 2}
    assert offers(client, status="hidden")[1] == {"Alfa", "Beta"}
    r = client.post("/api/offers/bulk", json={"uids": sample_offers, "starred": True})
    assert r.get_json() == {"updated": 3}


@pytest.mark.parametrize("body", [{"uids": ["x"]}, {"uids": ["x"], "status": "nope"}])
def test_bulk_validation(client, body):
    r = client.post("/api/offers/bulk", json=body)
    assert r.status_code == 400 and r.get_json()["error"]


# ------------------------------------------------------------------ ustawienia

def test_config_roundtrip(client):
    cfg = client.get("/api/config").get_json()
    assert cfg["max_pages"] >= 1 and "justjoin" in cfg["sources"]

    r = client.put("/api/config", json={
        "keywords": [" SQL ", "", "Python|Py"], "max_pages": "3", "headless": False,
        "my_voivodeships": ["lodzkie", "nie-ma-takiego"],
        "alive_check": {"after_scrape": False, "hours": 0},
        "sources": {"olx": {"enabled": False, "name": "zmieniona nazwa"}, "nieznany": {"enabled": True}},
        "cv_profiles": [{"name": "Data", "skills": ["SQL"], "roles": ["Data Engineer"], "years": 1, "level": "junior"}],
    })
    assert r.status_code == 200
    saved = client.get("/api/config").get_json()
    assert saved["keywords"] == ["SQL", "Python|Py"]
    assert saved["max_pages"] == 3 and saved["headless"] is False
    assert saved["my_voivodeships"] == ["lodzkie"], "nieznane województwa odrzucone"
    assert saved["alive_check"]["after_scrape"] is False
    assert saved["alive_check"]["hours"] == 1, "godziny co najmniej 1"
    assert saved["alive_check"]["max_per_run"] > 0, "pozostałe pola alive_check zostają"
    assert saved["sources"]["olx"]["enabled"] is False
    assert saved["sources"]["olx"]["name"] != "zmieniona nazwa", "nazwy portalu nie da się zmienić z API"
    assert "nieznany" not in saved["sources"]
    assert saved["cv_profiles"][0]["name"] == "Data" and saved["cv_profiles"][0]["id"]
    assert config.USER_PATH.exists(), "zapis do pliku config.json (tymczasowego)"


def test_cv_extract(client):
    r = client.post("/api/cv/extract", json={"text": "Pracowałem z Python, SQL i Power BI przez 3 lata."})
    skills = {s.lower() for s in r.get_json()["skills"]}
    assert {"python", "sql"} <= skills


def test_fit_scores_with_cv_profile(client, sample_offers):
    client.put("/api/config", json={"cv_profiles": [
        {"name": "Data", "skills": ["SQL"], "roles": ["Data Analyst"], "years": 1, "level": "junior"}]})
    data, _ = offers(client, cv="best", sort="fit")
    scores = [o["fit"]["score"] for o in data["offers"]]
    assert scores == sorted(scores, reverse=True) and all(0 <= s <= 100 for s in scores)
    assert data["offers"][0]["company"] == "Gamma", "Data Analyst z SQL powinien być najlepiej dopasowany"


# ------------------------------------------------------------------ eksport i zadania w tle

def test_export_xlsx(client, sample_offers):
    r = client.get("/api/export.xlsx", query_string={"status": "all", "sort": "company"})
    assert r.status_code == 200 and r.mimetype.endswith("spreadsheetml.sheet")
    ws = load_workbook(io.BytesIO(r.data)).active
    assert ws.cell(1, 1).value == "Stanowisko"
    assert [ws.cell(i, 2).value for i in range(2, 5)] == ["Alfa", "Beta", "Gamma"]
    assert ws.cell(2, ws.max_column).hyperlink.target == "https://p/1"


def test_scrape_endpoints_do_not_scrape_in_tests(client, monkeypatch):
    """Endpointy tylko delegują do RUNNER – podmieniamy go, żeby nic nie szło do internetu."""
    import app as app_module
    calls = []
    monkeypatch.setattr(app_module.RUNNER, "start", lambda only=None: calls.append(("scrape", only)) or True)
    monkeypatch.setattr(app_module.RUNNER, "start_alive", lambda uids=None: calls.append(("alive", uids)) or True)
    monkeypatch.setattr(app_module.RUNNER, "stop", lambda: calls.append(("stop", None)))

    assert client.post("/api/scrape", json={"only": ["justjoin"]}).get_json()["started"] is True
    assert client.post("/api/alive", json={"uids": ["a", "b"]}).get_json()["started"] is True
    assert client.post("/api/scrape/stop").get_json() == {"stopping": True}
    assert calls == [("scrape", ["justjoin"]), ("alive", ["a", "b"]), ("stop", None)]
    status = client.get("/api/scrape/status").get_json()
    assert {"running", "log", "done", "total"} <= status.keys()


def test_frontend_route_without_build(client, monkeypatch, tmp_path):
    import app as app_module
    monkeypatch.setattr(app_module, "FRONTEND_DIST", tmp_path / "no-dist")
    r = client.get("/some/spa/route")
    assert r.status_code == 503 and "npm run build" in r.get_data(as_text=True)


def test_frontend_spa_fallback(client, monkeypatch, tmp_path):
    import app as app_module
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<div id=root></div>", encoding="utf-8")
    (dist / "assets" / "a.js").write_text("console.log(1)", encoding="utf-8")
    monkeypatch.setattr(app_module, "FRONTEND_DIST", dist)
    with client.get("/assets/a.js") as r:  # pliki są strumieniowane – zamykamy odpowiedź
        assert r.get_data(as_text=True) == "console.log(1)"
    with client.get("/any/route") as r:
        assert "id=root" in r.get_data(as_text=True)


def test_fresh_install_keyword_edit_is_not_reverted(client):
    """Regresja: bez config.json pierwsza edycja fraz nie może być cofnięta przez migrację."""
    client.put("/api/config", json={"keywords": ["SQL"]})
    assert client.get("/api/config").get_json()["keywords"] == ["SQL"]
    assert client.get("/api/config").get_json()["keywords"] == ["SQL"], "także przy kolejnym odczycie"


def test_old_config_still_migrated_once(client):
    """Istniejący config.json bez znacznika migracji nadal dostaje nowe frazy (raz)."""
    import json
    config.USER_PATH.write_text(json.dumps({"keywords": ["SQL"]}), encoding="utf-8")
    kws = client.get("/api/config").get_json()["keywords"]
    assert kws[0] == "SQL" and any(k.startswith("Data Engineer") for k in kws)
    client.put("/api/config", json={"keywords": ["SQL"]})
    assert client.get("/api/config").get_json()["keywords"] == ["SQL"]
