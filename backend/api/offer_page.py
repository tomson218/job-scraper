"""A page of offers for the current request: queried, scored against the CVs and completed for the panel."""
from __future__ import annotations

from datetime import datetime, timezone

from flask import request

from api.common import ALL_ROWS, cv_profiles, filters_from_request, followup_days, is_fit_sort, skills_from_request, to_int
from api.session import current_user_id, user_cfg
from scraper.cv import cv_files, fit
from scraper.storage import db_read, db_sections
from scraper.offers import requirements, skill_filter
from scraper.rules import rules, rules_match
from scraper.insights import salary_insights
from scraper.common.predicates import is_none, is_present
from scraper.parsing.textutil import unpack


def _days_since(ts: str | None) -> int | None:
    if not is_present(ts):
        return None
    try:
        d = datetime.fromisoformat(ts)
    except ValueError:
        return None
    if is_none(d.tzinfo):
        d = d.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - d).days


def _cv_ranking(r: dict, profiles: list[dict], with_file: set[str]) -> list[dict]:
    return [{"profile": s["profile"], "profile_name": s["profile_name"], "score": s["score"],
             "matched": s["matched"], "missing": s["missing"], "has_file": s["profile"] in with_file}
            for s in fit.ranked(r, profiles)]


def is_applied(offer: dict) -> bool:
    return offer.get("status") == "applied"


def is_waiting_long(days: int, threshold: int) -> bool:
    return days >= threshold


#: what a page without the ranking gets instead (the ranking is computed only for the returned page)
_NO_RANKING = {"with_file": set(), "typical_pay": {}, "sections": {}}


def _ranking_context(rows: list[dict], profiles: list[dict]) -> dict:
    with_file = cv_files.with_file(current_user_id())
    return {"with_file": {p["id"] for p in profiles if p["id"] in with_file},
            "typical_pay": salary_insights.load(),
            "sections": db_sections.of_offers(current_user_id(), [r["uid"] for r in rows])}


def _page_context(rows: list[dict], ranking: bool) -> dict:
    """Everything the offers of one answer are completed with, read once per request."""
    profiles = cv_profiles()
    cfg = user_cfg()
    context = {"which": request.args.get("cv", ""), "profiles": profiles, "followup_days": followup_days(cfg),
               "rule_names": rules.rule_names(cfg), "requirements": requirements.normalize(cfg.get("requirements")),
               "skills": skills_from_request()[0], "ranking": ranking}
    return {**context, **(_ranking_context(rows, profiles) if ranking else _NO_RANKING)}


def is_scoring_wanted(context: dict) -> bool:
    return is_present(context["which"]) and is_present(context["profiles"])


def _add_fit(r: dict, context: dict) -> None:
    r["fit"] = fit.best(r, context["profiles"], context["which"]) if is_scoring_wanted(context) else None
    if context["ranking"]:
        r["cv_ranking"] = _cv_ranking(r, context["profiles"], context["with_file"])
        r["salary_compare"] = salary_insights.compare(r, context["typical_pay"])


def _add_lists(r: dict) -> None:
    r["contracts"] = unpack(r.get("contract"))
    r["employment"] = unpack(r.get("employment"))
    r["voivodeships"] = unpack(r.get("voivodeship"))
    r["content_flags"] = rules_match.unpack_flags(r.get("content_flags"))


def _rule_name(r: dict, names: dict) -> str | None:
    return names.get(r["rule_applied"], r["rule_applied"]) if is_present(r.get("rule_applied")) else None


def _days_waiting(r: dict) -> int | None:
    return _days_since(r.get("followup_at") or r.get("status_changed") or r.get("first_seen"))


def is_followup_due(r: dict, waited: int | None, threshold: int) -> bool:
    """Applied, and no reply for at least `threshold` days."""
    return is_applied(r) and not is_none(waited) and is_waiting_long(waited, threshold)


def _add_state(r: dict, context: dict) -> None:
    r["rule_name"] = _rule_name(r, context["rule_names"])
    waited = _days_waiting(r)
    r["followup_due"] = waited if is_followup_due(r, waited, context["followup_days"]) else None
    r["has_text"] = bool(r.pop("page_text", None))  # the text itself: GET /api/offers/<uid>/text
    r["req_issues"] = requirements.check(r, context["requirements"])  # only marked, never auto-rejected
    r["sections"] = context["sections"].get(r["uid"], [])
    r["skill_hits"] = skill_filter.hits(r, context["skills"]) if is_present(context["skills"]) else None


def with_fit(rows: list[dict], *, ranking: bool = False) -> list[dict]:
    """Adds the CV match result to offers (parameter cv=best|<profile id>|empty).

    ranking=True: also `cv_ranking` – all CV profiles from the best match
    (only for the returned page, not for the whole database).
    """
    context = _page_context(rows, ranking)
    for r in rows:
        _add_fit(r, context)
        _add_lists(r)
        _add_state(r, context)
    return rows


def is_within_fit(offer: dict, min_fit: int) -> bool:
    return offer["fit"]["score"] >= min_fit


def is_scoring_needed(by_fit: bool, min_fit: int) -> bool:
    """The CV match must be computed for every matching offer: sorting or filtering by it, with a CV chosen."""
    return (by_fit or is_present(min_fit)) and is_present(request.args.get("cv"))


def _with_enough_skills(rows: list[dict], chosen: list[str], needed: int) -> list[dict]:
    return [r for r in rows if skill_filter.has_enough(r, chosen, needed)] if is_present(chosen) else rows


def has_fit_of_at_least(r: dict, min_fit: int) -> bool:
    return is_present(r["fit"]) and is_within_fit(r, min_fit)


def _fit_score(r: dict) -> int:
    return r["fit"]["score"] if is_present(r["fit"]) else -1


def _scored(rows: list[dict], min_fit: int, by_fit: bool) -> list[dict]:
    rows = _with_score(rows)
    if is_present(min_fit):
        rows = [r for r in rows if has_fit_of_at_least(r, min_fit)]
    if by_fit:
        rows.sort(key=lambda r: -_fit_score(r))
    return rows


def query_offers(limit: int, offset: int, *, ranking: bool = False) -> tuple[list[dict], int]:
    """Offers for the filters of the current request.

    Plain pagination in SQL; when filtering by skills or sorting / filtering by CV match we go through all matching
    offers (both are computed in Python, not SQL) and only then cut out the page.
    """
    min_fit = to_int(request.args.get("min_fit"))
    by_fit = is_fit_sort(request.args.get("sort"))
    scoring = is_scoring_needed(by_fit, min_fit)
    chosen_skills, needed_skills = skills_from_request()
    if not (scoring or is_present(chosen_skills)):
        rows, total = db_read.query_offers(current_user_id(), **filters_from_request(), limit=limit, offset=offset)
        return with_fit(rows, ranking=ranking), total
    rows, _ = db_read.query_offers(current_user_id(), **filters_from_request(), limit=ALL_ROWS, offset=0)
    rows = _with_enough_skills(rows, chosen_skills, needed_skills)
    if scoring:
        rows = _scored(rows, min_fit, by_fit)
    return with_fit(rows[offset:offset + limit], ranking=ranking), len(rows)


def _with_score(rows: list[dict]) -> list[dict]:
    """Only the CV match (`fit`) – enough to filter and sort every matching offer; the page gets the rest later."""
    which = request.args.get("cv", "")
    profiles = cv_profiles()
    for r in rows:
        r["fit"] = fit.best(r, profiles, which) if is_present(profiles) else None
    return rows
