"""Shared by API modules: reading the filters and other parameters of a request from its URL."""
from __future__ import annotations

from flask import request

from api.session import current_user_id, user_cfg
from scraper.cv import fit
from scraper.offers import skill_filter
from scraper.storage import db, db_sections
from scraper.common.predicates import is_present

STATUSES = ("new", "interesting", "applied", "interview", "rejected", "hidden")
MAX_PAGE_SIZE = 1000
ALL_ROWS = 100_000


def to_int(v, default: int = 0) -> int:
    try:
        return int(v)
    except (TypeError, ValueError):
        return default


def is_flag_on(value: str | None) -> bool:
    return value == "1"


def is_reviewed_value(value: str | None) -> bool:
    return value in ("0", "1")


def is_fit_sort(sort: str | None) -> bool:
    return sort == "fit"


def filters_from_request() -> dict:
    """Query parameters (?status=&q=&sources=a,b&...) -> db_read.query_offers arguments."""
    a = request.args
    sort = a.get("sort", "newest")
    cfg = user_cfg()
    return dict(categories=split_param("categories"), q=a.get("q", "").strip(), sources=split_param("sources"),
                status=a.get("status", "active"),
                levels=split_param("levels"), remote=is_flag_on(a.get("remote")),
                salary_only=is_flag_on(a.get("salary")),
                keyword=a.get("keyword", ""), since=db.last_seen_at(current_user_id()),
                days=to_int(a.get("days")), sort="newest" if is_fit_sort(sort) else sort,
                contracts=split_param("contracts"), hide_b2b_only=is_flag_on(a.get("nob2b")),
                employment=split_param("employment"), max_minutes=to_int(a.get("max_min")),
                english=split_param("english"),
                voivodeships=split_param("voi"), with_remote=is_flag_on(a.get("voi_remote")),
                max_level=to_int(a.get("max_level")), level_unknown=is_flag_on(a.get("level_unknown", "1")),
                hide_dead=is_flag_on(a.get("hide_dead")), hybrid=is_flag_on(a.get("hybrid")),
                no_abroad=is_flag_on(a.get("no_abroad")),
                exp=a.get("exp", ""), followup_days=followup_days(cfg),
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


def cv_profiles() -> list[dict]:
    return fit.normalize_profiles(user_cfg().get("cv_profiles"))
