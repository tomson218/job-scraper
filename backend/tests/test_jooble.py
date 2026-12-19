"""Jooble adapter: the API key, the API answer and paging – fake HTTP, no internet (scraper/sources/jooble.py)."""
from __future__ import annotations

import pytest
import requests

from conftest import USER

from scraper.settings import config, settings_store
from scraper.sources import BY_KEY
from scraper.sources.base import Context
from scraper.sources.jooble import ENV_KEY, FULL_PAGE, Jooble, parse_jobs
from scraper.web.net import Blocked

#: two jobs in the shape of the API answer (fields trimmed): a full-time UoP offer with a salary, a remote B2B one
JOB = {"id": -100, "title": "<b>Analityk</b> danych", "location": "Warszawa",
       "snippet": "Umowa o pracę, pełny&nbsp;etat. Szukamy <b>analityka</b>...",
       "salary": "8 000 - 11 000 zł", "source": "pracuj.pl", "type": "Full-time",
       "link": "https://pl.jooble.org/desc/-100?ckey=analityk&rgn=-1&pos=1", "company": "Gamma S.A.",
       "updated": "2026-12-10T00:00:00.0000000"}
REMOTE_JOB = {"id": -101, "title": "Data Analyst", "location": "Polska", "snippet": "Współpraca B2B, praca zdalna.",
              "salary": "", "type": "", "link": "https://pl.jooble.org/desc/-101?ckey=x", "company": "Delta"}


class FakeResponse:
    def __init__(self, data: dict):
        self.data = data

    def json(self):
        return self.data


class FakeHttp:
    """Each call gets the next prepared answer (a dict or an exception); the calls are recorded."""

    def __init__(self, answers: list):
        self.answers = list(answers)
        self.calls: list[tuple[str, dict]] = []

    def post_json(self, url, body, **_kwargs):
        self.calls.append((url, body))
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return FakeResponse(answer)


def adapter(answers: list, *, api_key: str = "", max_pages: int = 3) -> tuple[Jooble, FakeHttp, list[str]]:
    cfg = {**settings_store.load(USER), "keywords": ["Analityk danych"], "max_pages": max_pages}
    cfg["sources"] = {**cfg["sources"], "jooble": {**cfg["sources"]["jooble"], "api_key": api_key}}
    logs: list[str] = []
    ctx = Context(cfg, logs.append, lambda: False)
    ctx.http = FakeHttp(answers)
    return Jooble(ctx), ctx.http, logs


@pytest.fixture(autouse=True)
def no_key_in_environment(monkeypatch):
    monkeypatch.delenv(ENV_KEY, raising=False)


def test_jobs_are_read_with_salary_contract_working_time_and_remote_work():
    offers = [o.finalize() for o in parse_jobs({"totalCount": 2, "jobs": [JOB, REMOTE_JOB]})]

    result = [(o.title, o.company, o.location, o.url, o.remote, o.work_mode, o.contracts, o.employment,
               o.salary_min, o.salary_max, o.salary_currency, o.published_at[:10]) for o in offers]
    expected = [
        ("Analityk danych", "Gamma S.A.", "Warszawa", "https://pl.jooble.org/desc/-100", False, "", ["uop"],
         ["full"], 8000.0, 11000.0, "PLN", "2026-12-10"),
        ("Data Analyst", "Delta", "Polska", "https://pl.jooble.org/desc/-101", True, "remote", ["b2b"], [],
         None, None, "", ""),
    ]
    assert result == expected


def test_a_job_without_a_link_is_skipped():
    result = parse_jobs({"jobs": [{**JOB, "link": ""}]})

    expected = []
    assert result == expected


def test_without_an_api_key_the_board_is_skipped_without_asking_the_api():
    jooble, http, logs = adapter([])

    offers = jooble.fetch()

    result = (offers, http.calls, any("no API key" in m for m in logs))
    expected = ([], [], True)
    assert result == expected


def test_the_key_from_the_environment_goes_into_the_api_url(monkeypatch):
    monkeypatch.setenv(ENV_KEY, "env-key")
    jooble, http, _ = adapter([{"jobs": [JOB]}])

    jooble.search("Analityk danych")

    result = http.calls[0]
    expected = ("https://pl.jooble.org/api/env-key", {"keywords": "Analityk danych", "location": "Polska", "page": 1})
    assert result == expected


def test_search_asks_for_the_next_page_only_after_a_full_one():
    full = {"jobs": [{**JOB, "link": f"https://pl.jooble.org/desc/{n}"} for n in range(FULL_PAGE)]}
    jooble, http, _ = adapter([full, {"jobs": [REMOTE_JOB]}], api_key="k")

    offers = jooble.search("Analityk danych")

    result = (len(offers), [body["page"] for _url, body in http.calls])
    expected = (FULL_PAGE + 1, [1, 2])
    assert result == expected


def test_the_api_key_never_reaches_an_error_message():
    jooble, _, _ = adapter([Blocked("HTTP 429 from https://pl.jooble.org/api/secret-key")], api_key="secret-key")

    with pytest.raises(Blocked) as raised:
        jooble.search("Analityk danych")

    result = "secret-key" in str(raised.value)
    expected = False
    assert result == expected


def test_the_board_is_registered_and_enabled_by_default():
    result = (BY_KEY["jooble"].name, config.default_config()["sources"]["jooble"])
    expected = ("Jooble", {"enabled": True, "name": "Jooble", "strict_title_match": True})
    assert result == expected
