"""Wspólne fixture'y testów. Testy NIGDY nie dotykają prawdziwego data/offers.db ani config.json.

Zmienne środowiskowe są ustawiane tutaj, zanim jakikolwiek test zaimportuje `scraper` / `app`
(pytest ładuje conftest.py jako pierwszy), więc nawet import `app` (który woła db.init())
trafia do katalogu tymczasowego.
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
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))  # backend/ na ścieżce importów

import pytest  # noqa: E402

from scraper import config, db, models  # noqa: E402


@pytest.fixture(autouse=True)
def isolated_storage(tmp_path, monkeypatch):
    """Każdy test: własna pusta baza i własny config.json."""
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "offers.db")
    monkeypatch.setattr(config, "USER_PATH", tmp_path / "config.json")
    # stary config.json w głównym folderze projektu – NIGDY nie ruszamy prawdziwego pliku
    monkeypatch.setattr(config, "LEGACY_USER_PATH", tmp_path / "legacy-root" / "config.json")
    monkeypatch.setattr(config, "DATA_DIR", tmp_path)  # np. wgrane pliki CV (data/cv/...)
    monkeypatch.setattr(models, "EXTRA_CITIES", {})
    db.init()
    yield tmp_path


@pytest.fixture
def app(tmp_path):
    from api import create_app
    application = create_app(frontend_dist=tmp_path / "no-dist")
    application.config.update(TESTING=True)
    return application


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def seed():
    """Wstawia oferty do bazy: seed(Offer(...), ...) -> lista uid w kolejności podania."""
    def _seed(*offers: models.Offer) -> list[str]:
        finalized = [o.finalize() for o in offers]
        db.upsert(finalized)
        return [o.uid for o in finalized]
    return _seed


@pytest.fixture
def sample_offers(seed):
    """Trzy różne oferty: junior UoP w Kielcach, senior B2B w Gdańsku, zdalna B2B+UoP z widełkami."""
    return seed(
        models.Offer("pracuj", "Junior SQL Developer", "https://p/1", company="Alfa", location="Kielce",
                     tags=["umowa o pracę"], keywords=["SQL"]),
        models.Offer("justjoin", "Senior Python Developer", "https://j/2", company="Beta", location="Gdańsk",
                     tags=["kontrakt B2B", "Python"], keywords=["Python Developer"]),
        models.Offer("nofluffjobs", "Data Analyst", "https://n/3", company="Gamma", location="Zdalnie", remote=True,
                     tags=["B2B", "UoP", "SQL"], salary_min=10000, salary_max=14000, salary_currency="PLN",
                     salary_period="month", keywords=["Data Analyst"]),
    )
