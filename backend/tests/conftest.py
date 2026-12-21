"""Shared test fixtures. Tests NEVER touch the real data/offers.db or config.json.

Environment variables are set here, before any test imports `scraper` / `app`
(pytest loads conftest.py first), so even importing `app` (which calls db.init())
lands in a temporary directory.
"""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

_SESSION_DIR = Path(tempfile.mkdtemp(prefix="job-offers-tests-"))
os.environ["JOBS_DATA_DIR"] = str(_SESSION_DIR / "data")
os.environ["JOBS_CONFIG_PATH"] = str(_SESSION_DIR / "config.json")
os.environ["JOBS_FORCE_HEADLESS"] = "1"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))  # backend/ on the import path

import pytest  # noqa: E402

import requests  # noqa: E402
from flask.testing import FlaskClient  # noqa: E402

from scraper.settings import config
from scraper.storage import category_index, db, db_save, offer_cache
from scraper.parsing import models
from scraper.jobs import travel
from scraper.accounts import users


class OfflineSession:
    """HTTP session that always reports no network (instead of real requests to OpenStreetMap)."""

    def get(self, *_args, **_kwargs):
        raise requests.ConnectionError("tests run offline")


@pytest.fixture(autouse=True)
def isolated_storage(tmp_path, monkeypatch):
    """Every test gets its own empty database and its own config.json."""
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "offers.db")
    monkeypatch.setattr(config, "USER_PATH", tmp_path / "config.json")
    # old config.json in the project root – NEVER touch the real file
    monkeypatch.setattr(config, "LEGACY_USER_PATH", tmp_path / "legacy-root" / "config.json")
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)  # e.g. uploaded CV files (data/cv/...)
    monkeypatch.setattr(models, "EXTRA_CITIES", {})
    # commute (OpenStreetMap): tests never go online – test_travel.py provides its own fake
    monkeypatch.setattr(travel, "new_session", OfflineSession)
    # Redis read cache off (test_offer_read_cache.py turns it on with fakeredis)
    monkeypatch.setattr(offer_cache, "_instance", offer_cache.ReadCache(None))
    monkeypatch.setattr(category_index, "_instance", category_index.CategoryIndex(None))
    db.init()
    users.register(TEST_EMAIL, TEST_PASSWORD)  # the owner, id 1 (USER)
    yield tmp_path


class CsrfClient(FlaskClient):
    """Test browser that, like the panel, repeats the CSRF cookie in the X-CSRF-TOKEN header."""

    def open(self, *args, **kwargs):
        path = str(args[0] if args else kwargs.get("path", ""))
        cookie = self.get_cookie("csrf_refresh_token" if path.endswith("/auth/refresh") else "csrf_access_token")
        headers = dict(kwargs.pop("headers", None) or {})
        if cookie is not None:
            headers.setdefault("X-CSRF-TOKEN", cookie.value)
        return super().open(*args, headers=headers, **kwargs)


@pytest.fixture
def app(tmp_path):
    from api import create_app
    application = create_app(frontend_dist=tmp_path / "no-dist")
    application.config.update(TESTING=True)
    application.test_client_class = CsrfClient
    return application


TEST_EMAIL = "tester@example.com"
TEST_PASSWORD = "correct horse battery"
#: the owner account (id 1) – exists in every test, like the first account of a real install
USER = 1


@pytest.fixture
def anonymous_client(app):
    """A browser that has not logged in."""
    return app.test_client()


@pytest.fixture
def client(app):
    """A browser logged in as the owner (TEST_EMAIL, id 1) – most of the API needs a logged-in user."""
    c = app.test_client()
    c.post("/api/auth/login", json={"email": TEST_EMAIL, "password": TEST_PASSWORD})
    return c


PLAIN_EMAIL = "plain.user@example.com"
PLAIN_PASSWORD = "another long password"


@pytest.fixture
def plain_client(app):
    """A browser logged in as a second account – a plain user, not an admin."""
    users.register(PLAIN_EMAIL, PLAIN_PASSWORD)
    c = app.test_client()
    c.post("/api/auth/login", json={"email": PLAIN_EMAIL, "password": PLAIN_PASSWORD})
    return c


@pytest.fixture
def seed():
    """Inserts offers into the database: seed(Offer(...), ...) -> list of uids in the given order."""
    def _seed(*offers: models.Offer) -> list[str]:
        finalized = [o.finalize() for o in offers]
        db_save.upsert(finalized)
        return [o.uid for o in finalized]
    return _seed


@pytest.fixture
def sample_offers(seed):
    """Three different offers: junior UoP in Kielce, senior B2B in Gdańsk, remote B2B+UoP with a salary range."""
    return seed(
        models.Offer("pracuj", "Junior SQL Developer", "https://p/1", company="Alfa", location="Kielce",
                     tags=["umowa o pracę"], keywords=["SQL"]),
        models.Offer("justjoin", "Senior Python Developer", "https://j/2", company="Beta", location="Gdańsk",
                     tags=["kontrakt B2B", "Python"], keywords=["Python Developer"]),
        models.Offer("nofluffjobs", "Data Analyst", "https://n/3", company="Gamma", location="Zdalnie", remote=True,
                     tags=["B2B", "UoP", "SQL"], salary_min=10000, salary_max=14000, salary_currency="PLN",
                     salary_period="month", keywords=["Data Analyst"]),
    )
