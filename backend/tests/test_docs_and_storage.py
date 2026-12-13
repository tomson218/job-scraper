"""API documentation matches the code + data storage (config.json in data/, SQLite journal mode)."""
from __future__ import annotations

from conftest import USER

import json
import re
from pathlib import Path

import pytest
import yaml

from api import common
from scraper.settings import config, settings_store
from scraper.storage import db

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


def _resolves(ref: str) -> bool:
    node = SPEC
    try:
        for part in ref.split("/"):
            node = node[part]
    except KeyError:
        return False
    return True


def _is_documented(op: dict) -> bool:
    return bool(op.get("summary") and op.get("tags") and op.get("responses"))


def test_every_endpoint_is_documented_and_vice_versa(app):
    """Adding / removing an endpoint -> update api/openapi.yaml (otherwise this test fails)."""
    code, docs = _flask_routes(app), _spec_routes()

    result = {"undocumented_endpoints": code - docs, "documented_but_missing": docs - code}
    expected = {"undocumented_endpoints": set(), "documented_but_missing": set()}
    assert result == expected


def test_spec_is_valid_openapi_3_with_resolvable_refs():
    refs = set(re.findall(r'"\$ref": "#/([^"]+)"', json.dumps(SPEC)))
    operations = [(method, path, op) for path, item in SPEC["paths"].items() for method, op in item.items()
                  if method.upper() in METHODS]

    result = {
        "version_major": SPEC["openapi"].split(".")[0],
        "broken_refs": sorted(ref for ref in refs if not _resolves(ref)),
        "incomplete_operations": [(method, path) for method, path, op in operations if not _is_documented(op)],
    }
    expected = {"version_major": "3", "broken_refs": [], "incomplete_operations": []}
    assert result == expected


def test_spec_and_swagger_ui_are_served_locally(client):
    spec = client.get("/api/openapi.yaml")
    page = client.get("/api/docs")
    with client.get("/api/docs/static/swagger-ui-bundle.js") as js:
        js_status, js_size = js.status_code, len(js.data)

    result = {
        "spec_status": spec.status_code,
        "spec_title_is_job_offers": yaml.safe_load(spec.data)["info"]["title"].startswith("Job offers"),
        "page_status": page.status_code,
        "page_has_swagger": b"SwaggerUIBundle" in page.data,
        "page_body_has_external_urls": b"http" in page.data.split(b"<body>")[1],  # no CDN on the page
        "js_status": js_status,
        "js_is_large": js_size > 100_000,
    }
    expected = {
        "spec_status": 200,
        "spec_title_is_job_offers": True,
        "page_status": 200,
        "page_has_swagger": True,
        "page_body_has_external_urls": False,
        "js_status": 200,
        "js_is_large": True,
    }
    assert result == expected


def test_api_errors_are_json(client):
    not_found = client.get("/api/nie-ma-takiego")
    not_allowed = client.delete("/api/meta")

    result = (not_found.status_code, bool(not_found.get_json()["error"]),
              not_allowed.status_code, bool(not_allowed.get_json()["error"]))
    expected = (404, True, 405, True)
    assert result == expected


# ------------------------------------------------------------------ data: config.json in data/

def test_config_lives_next_to_the_database(tmp_path):
    result = (config.USER_PATH.parent, config.DATA_DIR)
    expected = (tmp_path, tmp_path)
    assert result == expected


def test_legacy_root_config_is_moved_into_data(tmp_path):
    config.LEGACY_USER_PATH.parent.mkdir(parents=True)
    config.LEGACY_USER_PATH.write_text(json.dumps({"keywords": ["Rust"], "_migrations": sorted(config.MIGRATIONS)}),
                                       encoding="utf-8")

    keywords = settings_store.load(USER)["keywords"]

    result = (keywords, config.USER_PATH.exists(), config.LEGACY_USER_PATH.exists())
    expected = (["Rust"], True, False)
    assert result == expected


def test_legacy_config_ignored_when_new_exists(tmp_path):
    """The old file is not removed when the new one already exists."""
    config.USER_PATH.write_text(json.dumps({"keywords": ["Go"], "_migrations": sorted(config.MIGRATIONS)}), encoding="utf-8")
    config.LEGACY_USER_PATH.parent.mkdir(parents=True)
    config.LEGACY_USER_PATH.write_text(json.dumps({"keywords": ["Rust"]}), encoding="utf-8")

    keywords = settings_store.load(USER)["keywords"]

    result = (keywords, config.LEGACY_USER_PATH.exists())
    expected = (["Go"], True)
    assert result == expected


# ------------------------------------------------------------------ SQLite journal mode

@pytest.mark.parametrize("mode", ["WAL", "DELETE"])
def test_journal_mode_is_configurable(tmp_path, monkeypatch, mode):
    monkeypatch.setattr(db, "DB_PATH", tmp_path / f"{mode}.db")
    monkeypatch.setattr(db, "JOURNAL_MODE", mode)

    db.init()
    with db.connect() as con:
        journal_mode = con.execute("PRAGMA journal_mode").fetchone()[0].upper()
        con.execute("INSERT INTO meta(key, value) VALUES ('x', '1')")
        con.commit()
        # the -wal (and -shm) file exists only in WAL mode, while the connection is open
        wal_exists = (tmp_path / f"{mode}.db-wal").exists()

    result = (journal_mode, wal_exists)
    expected = (mode, mode == "WAL")
    assert result == expected
