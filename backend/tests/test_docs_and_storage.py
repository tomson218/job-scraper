"""Dokumentacja API zgodna z kodem + przechowywanie danych (config.json w data/, tryb dziennika SQLite)."""
from __future__ import annotations

import json
import re
from pathlib import Path

import pytest
import yaml

from api import common
from scraper import config, db

SPEC = yaml.safe_load(Path(common.__file__).with_name("openapi.yaml").read_text(encoding="utf-8"))
METHODS = {"GET", "POST", "PUT", "PATCH", "DELETE"}


def _flask_routes(app) -> set[tuple[str, str]]:
    out = set()
    for rule in app.url_map.iter_rules():
        if not rule.rule.startswith("/api/") or rule.endpoint.startswith("docs.docs_static"):
            continue
        path = re.sub(r"<(?:[^:>]+:)?([^>]+)>", r"{\1}", rule.rule[len("/api"):])
        out |= {(m, path) for m in rule.methods & METHODS}
    return out


def _spec_routes() -> set[tuple[str, str]]:
    return {(m.upper(), path) for path, item in SPEC["paths"].items() for m in item if m.upper() in METHODS}


def test_every_endpoint_is_documented_and_vice_versa(app):
    """Dodajesz / usuwasz endpoint -> zaktualizuj api/openapi.yaml (inaczej ten test nie przejdzie)."""
    code, docs = _flask_routes(app), _spec_routes()
    assert code - docs == set(), "endpointy bez dokumentacji"
    assert docs - code == set(), "dokumentacja endpointów, których nie ma"


def test_spec_is_valid_openapi_3_with_resolvable_refs():
    assert SPEC["openapi"].startswith("3.")
    text = json.dumps(SPEC)
    for ref in set(re.findall(r'"\$ref": "#/([^"]+)"', text)):
        node = SPEC
        for part in ref.split("/"):
            node = node[part]  # KeyError = zepsuty $ref
    for path, item in SPEC["paths"].items():
        for method, op in item.items():
            if method.upper() in METHODS:
                assert op.get("summary") and op.get("tags") and op.get("responses"), (method, path)


def test_spec_and_swagger_ui_are_served_locally(client):
    r = client.get("/api/openapi.yaml")
    assert r.status_code == 200 and yaml.safe_load(r.data)["info"]["title"].startswith("Job offers")
    page = client.get("/api/docs")
    assert page.status_code == 200 and b"SwaggerUIBundle" in page.data
    assert b"http" not in page.data.split(b"<body>")[1], "żadnych zewnętrznych adresów (CDN) na stronie"
    with client.get("/api/docs/static/swagger-ui-bundle.js") as js:
        assert js.status_code == 200 and len(js.data) > 100_000


def test_api_errors_are_json(client):
    r = client.get("/api/nie-ma-takiego")
    assert r.status_code == 404 and r.get_json()["error"]
    r = client.delete("/api/meta")
    assert r.status_code == 405 and r.get_json()["error"]


# ------------------------------------------------------------------ dane: config.json w data/

def test_config_lives_next_to_the_database(tmp_path):
    assert config.USER_PATH.parent == config.DATA_DIR == tmp_path


def test_legacy_root_config_is_moved_into_data(tmp_path):
    config.LEGACY_USER_PATH.parent.mkdir(parents=True)
    config.LEGACY_USER_PATH.write_text(json.dumps({"keywords": ["Rust"], "_migrations": sorted(config.MIGRATIONS)}),
                                       encoding="utf-8")
    assert config.load()["keywords"] == ["Rust"]
    assert config.USER_PATH.exists() and not config.LEGACY_USER_PATH.exists()


def test_legacy_config_ignored_when_new_exists(tmp_path):
    config.USER_PATH.write_text(json.dumps({"keywords": ["Go"], "_migrations": sorted(config.MIGRATIONS)}), encoding="utf-8")
    config.LEGACY_USER_PATH.parent.mkdir(parents=True)
    config.LEGACY_USER_PATH.write_text(json.dumps({"keywords": ["Rust"]}), encoding="utf-8")
    assert config.load()["keywords"] == ["Go"]
    assert config.LEGACY_USER_PATH.exists(), "starego pliku nie usuwamy, gdy jest już nowy"


# ------------------------------------------------------------------ tryb dziennika SQLite

@pytest.mark.parametrize("mode", ["WAL", "DELETE"])
def test_journal_mode_is_configurable(tmp_path, monkeypatch, mode):
    monkeypatch.setattr(db, "DB_PATH", tmp_path / f"{mode}.db")
    monkeypatch.setattr(db, "JOURNAL_MODE", mode)
    db.init()
    with db.connect() as con:
        assert con.execute("PRAGMA journal_mode").fetchone()[0].upper() == mode
        con.execute("INSERT INTO meta(key, value) VALUES ('x', '1')")
        con.commit()
        # plik -wal (i -shm) istnieje tylko w trybie WAL, dopóki połączenie jest otwarte
        assert (tmp_path / f"{mode}.db-wal").exists() == (mode == "WAL")
