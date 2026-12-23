"""Application statistics: what counts as an application and as a reply."""
from __future__ import annotations

from conftest import USER

from scraper.insights import application_stats
from scraper.settings import settings_store
from scraper.storage import db_state
from scraper.parsing.models import Offer


def offer(n: int, source: str = "olx") -> Offer:
    return Offer(source=source, title=f"Data Analyst {n}", company="ACME", url=f"https://example.com/{n}")


def history(*events: str, applied_cv: str | None = None) -> list[dict]:
    return [{"uid": "a", "event": e, "cv": None, "source": "olx", "applied_cv": applied_cv} for e in events]


def counters(*events: str, applied_cv: str | None = None) -> tuple | None:
    found = application_stats.application_of(history(*events, applied_cv=applied_cv))
    if found is None:
        return None
    return tuple(int(found[name]) for name in application_stats.COUNTERS)


def test_application_without_an_answer_is_waiting():
    result = counters("applied", "reminded")

    expected = (1, 0, 0, 0, 1)
    assert result == expected


def test_interview_followed_by_rejection_counts_as_both():
    result = counters("applied", "interview", "rejected")

    expected = (1, 1, 1, 1, 0)
    assert result == expected


def test_rejecting_an_offer_never_applied_to_is_not_an_application():
    result = [counters("rejected"), counters("interesting", "hidden")]

    expected = [None, None]
    assert result == expected


def test_an_undone_application_is_not_counted():
    result = counters("applied", "new", "rejected")

    expected = None
    assert result == expected


def test_old_rejection_with_a_sent_cv_is_an_application():
    result = counters("rejected", applied_cv="data")

    expected = (1, 1, 0, 1, 0)
    assert result == expected


def test_endpoint_splits_by_job_board_and_cv(client, seed):
    settings_store.save(USER, {"cv_profiles": [{"id": "data", "name": "Data", "skills": ["SQL"]}]})
    first, second, third = seed(offer(1), offer(2), offer(3, "pracuj"))
    db_state.update_offer(USER, first, status="applied", applied_cv="data")
    db_state.update_offer(USER, first, status="interview")
    db_state.update_offer(USER, second, status="applied")
    db_state.update_offer(USER, third, status="applied", applied_cv="data")

    report = client.get("/api/applications/stats").get_json()

    result = {
        "total": (report["total"]["applications"], report["total"]["interviews"], report["total"]["waiting"]),
        "sources": [(g["name"], g["applications"]) for g in report["by_source"]],
        "cvs": [(g["name"], g["applications"], g["replies"]) for g in report["by_cv"]],
    }
    expected = {
        "total": (3, 1, 2),
        "sources": [("OLX praca", 2), ("pracuj.pl", 1)],
        "cvs": [("Data", 2, 1), ("CV not recorded", 1, 0)],
    }
    assert result == expected
