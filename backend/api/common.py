"""Shared by API modules: parsing filters from the URL, CV matching, querying offers."""
from __future__ import annotations

from datetime import datetime, timezone
from functools import wraps
from typing import Callable

from flask import jsonify, request
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request

from scraper.accounts import users

from scraper.cv import cv_files, fit
from scraper.storage import db, db_sections
from scraper.offers import requirements, skill_filter
from scraper.rules import rules, rules_match
from scraper.insights import salary_insights
from scraper.settings import settings_store
from scraper.common.predicates import is_none, is_present
from scraper.parsing.textutil import unpack

STATUSES = ("new", "interesting", "applied", "interview", "rejected", "hidden")
MAX_PAGE_SIZE = 1000
ALL_ROWS = 100_000


def to_int(v, default: int = 0) -> int:
    try:
        return int(v)
    except (TypeError, ValueError):
        return default


class NoUserError(RuntimeError):
    """An endpoint asked for the logged-in account where there is none – a bug (never fall back to an account)."""


def current_user_id() -> int:
    """The logged-in account (JWT subject). Every /api endpoint behind the login gate has one."""
    verify_jwt_in_request(optional=True)  # already verified by the login gate; outside it there is no account
    identity = get_jwt_identity()
    if not is_present(identity):
        raise NoUserError("no logged-in account for this request")
    return int(identity)


#: HTTP 403 answer when a plain user asks for something only an admin may do
ADMIN_ONLY = "only an admin can change the shared offers"


def is_current_admin() -> bool:
    """The logged-in account is an admin (read from the database, so a changed role counts at once)."""
    return users.is_admin(current_user_id())


def admin_required(view: Callable) -> Callable:
    """Endpoint only for admins: anyone else gets 403 (the login gate has already answered 401 to strangers)."""
    @wraps(view)
    def guarded(*args, **kwargs):
        if not is_current_admin():
            return jsonify({"error": ADMIN_ONLY}), 403
        return view(*args, **kwargs)
    return guarded


def user_cfg() -> dict:
    """The logged-in account's own settings (their user_settings row, merged over the defaults)."""
    return settings_store.load(current_user_id())


def is_flag_on(value: str | None) -> bool:
    return value == "1"


def is_reviewed_value(value: str | None) -> bool:
    return value in ("0", "1")


def is_fit_sort(sort: str | None) -> bool:
    return sort == "fit"


def is_group_named(group: dict, name: str) -> bool:
    return group["name"].lower() == name.lower()


def group_patterns(name: str | None, cfg: dict) -> list[str] | None:
    """Title patterns of the job group `name` (None = no group asked for, [] = unknown group: nothing matches)."""
    if not is_present(name):
        return None
    g = next((g for g in rules.normalize_groups(cfg.get("title_groups")) if is_group_named(g, name)), None)
    return g["patterns"] if is_present(g) else []


def filters_from_request() -> dict:
    """Query parameters (?status=&q=&sources=a,b&...) -> db.query_offers arguments."""
    a = request.args
    split = lambda k: [x for x in a.get(k, "").split(",") if is_present(x)]  # noqa: E731
    sort = a.get("sort", "newest")
    cfg = user_cfg()
    group = group_patterns(a.get("group"), cfg)
    return dict(q=a.get("q", "").strip(), sources=split("sources"), status=a.get("status", "active"),
                levels=split("levels"), remote=is_flag_on(a.get("remote")), salary_only=is_flag_on(a.get("salary")),
                keyword=a.get("keyword", ""), since=db.last_seen_at(current_user_id()),
                days=to_int(a.get("days")), sort="newest" if is_fit_sort(sort) else sort,
                contracts=split("contracts"), hide_b2b_only=is_flag_on(a.get("nob2b")),
                employment=split("employment"), max_minutes=to_int(a.get("max_min")), english=split("english"),
                voivodeships=split("voi"), with_remote=is_flag_on(a.get("voi_remote")),
                max_level=to_int(a.get("max_level")), level_unknown=is_flag_on(a.get("level_unknown", "1")),
                hide_dead=is_flag_on(a.get("hide_dead")), hybrid=is_flag_on(a.get("hybrid")),
                no_abroad=is_flag_on(a.get("no_abroad")),
                exp=a.get("exp", ""), group=group, followup_days=followup_days(cfg),
                followup_only=is_flag_on(a.get("followup")), max_km=to_int(a.get("max_km")),
                reviewed=a.get("reviewed", "") if is_reviewed_value(a.get("reviewed")) else "",
                hide_applied=is_flag_on(a.get("hide_applied")),
                section=db_sections.filter_id(current_user_id(), a.get("section")))


def split_param(name: str) -> list[str]:
    return [x for x in request.args.get(name, "").split(",") if is_present(x.strip())]


def skills_from_request() -> tuple[list[str], int]:
    """The skills filter (?skills=Python,SQL,...&min_skills=3): the chosen skills and how many an offer needs."""
    chosen = skill_filter.wanted(split_param("skills"))
    return chosen, skill_filter.needed(to_int(request.args.get("min_skills"), 1), chosen)


def followup_days(cfg: dict | None = None) -> int:
    return max(1, to_int((cfg or user_cfg()).get("followup_days"), 14))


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


def cv_profiles() -> list[dict]:
    return fit.normalize_profiles(user_cfg().get("cv_profiles"))


def _cv_ranking(r: dict, profiles: list[dict], with_file: set[str]) -> list[dict]:
    return [{"profile": s["profile"], "profile_name": s["profile_name"], "score": s["score"],
             "matched": s["matched"], "missing": s["missing"], "has_file": s["profile"] in with_file}
            for s in fit.ranked(r, profiles)]


def is_applied(offer: dict) -> bool:
    return offer.get("status") == "applied"


def is_waiting_long(days: int, threshold: int) -> bool:
    return days >= threshold


#: what a page without the ranking gets instead (the ranking is computed only for the returned page)
_NO_RANKING = {"with_file": set(), "groups": [], "typical_pay": {}, "sections": {}}


def _ranking_context(rows: list[dict], profiles: list[dict], cfg: dict) -> dict:
    groups = rules.normalize_groups(cfg.get("title_groups"))
    return {"with_file": {p["id"] for p in profiles if is_present(cv_files.get(current_user_id(), p["id"]))},
            "groups": groups, "typical_pay": salary_insights.load(groups),
            "sections": db_sections.of_offers(current_user_id(), [r["uid"] for r in rows])}


def _page_context(rows: list[dict], ranking: bool) -> dict:
    """Everything the offers of one answer are completed with, read once per request."""
    profiles = cv_profiles()
    cfg = user_cfg()
    context = {"which": request.args.get("cv", ""), "profiles": profiles, "followup_days": followup_days(cfg),
               "rule_names": rules.rule_names(cfg), "requirements": requirements.normalize(cfg.get("requirements")),
               "skills": skills_from_request()[0], "ranking": ranking}
    return {**context, **(_ranking_context(rows, profiles, cfg) if ranking else _NO_RANKING)}


def is_scoring_wanted(context: dict) -> bool:
    return is_present(context["which"]) and is_present(context["profiles"])


def _add_fit(r: dict, context: dict) -> None:
    r["fit"] = fit.best(r, context["profiles"], context["which"]) if is_scoring_wanted(context) else None
    if context["ranking"]:
        r["cv_ranking"] = _cv_ranking(r, context["profiles"], context["with_file"])
        r["salary_compare"] = salary_insights.compare(r, context["groups"], context["typical_pay"])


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
        rows, total = db.query_offers(current_user_id(), **filters_from_request(), limit=limit, offset=offset)
        return with_fit(rows, ranking=ranking), total
    rows, _ = db.query_offers(current_user_id(), **filters_from_request(), limit=ALL_ROWS, offset=0)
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
