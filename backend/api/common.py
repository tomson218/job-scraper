"""Shared by API modules: parsing filters from the URL, CV matching, querying offers."""
from __future__ import annotations

from flask import request

from datetime import datetime, timezone

from scraper import config, cv_files, db, fit, requirements, rules
from scraper.models import unpack

STATUSES = ("new", "interesting", "applied", "interview", "rejected", "hidden")
MAX_PAGE_SIZE = 1000
ALL_ROWS = 100_000


def to_int(v, default: int = 0) -> int:
    try:
        return int(v)
    except (TypeError, ValueError):
        return default


def filters_from_request() -> dict:
    """Query parameters (?status=&q=&sources=a,b&...) -> db.query_offers arguments."""
    a = request.args
    split = lambda k: [x for x in a.get(k, "").split(",") if x]  # noqa: E731
    sort = a.get("sort", "newest")
    cfg = config.load()
    group = None
    if a.get("group"):
        g = next((g for g in rules.normalize_groups(cfg.get("title_groups"))
                  if g["name"].lower() == a["group"].lower()), None)
        group = g["patterns"] if g else []
    return dict(q=a.get("q", "").strip(), sources=split("sources"), status=a.get("status", "active"),
                levels=split("levels"), remote=a.get("remote") == "1", salary_only=a.get("salary") == "1",
                keyword=a.get("keyword", ""), since=db.get_meta("last_seen_at", "") or "",
                days=to_int(a.get("days")), sort="newest" if sort == "fit" else sort,
                contracts=split("contracts"), hide_b2b_only=a.get("nob2b") == "1",
                voivodeships=split("voi"), with_remote=a.get("voi_remote") == "1",
                max_level=to_int(a.get("max_level")), level_unknown=a.get("level_unknown", "1") == "1",
                hide_dead=a.get("hide_dead") == "1", hybrid=a.get("hybrid") == "1", no_abroad=a.get("no_abroad") == "1",
                exp=a.get("exp", ""), group=group, followup_days=followup_days(cfg),
                followup_only=a.get("followup") == "1", max_km=to_int(a.get("max_km")))


def followup_days(cfg: dict | None = None) -> int:
    return max(1, to_int((cfg or config.load()).get("followup_days"), 14))


def _days_since(ts: str | None) -> int | None:
    if not ts:
        return None
    try:
        d = datetime.fromisoformat(ts)
    except ValueError:
        return None
    if d.tzinfo is None:
        d = d.replace(tzinfo=timezone.utc)
    return (datetime.now(timezone.utc) - d).days


def cv_profiles() -> list[dict]:
    return fit.normalize_profiles(config.load().get("cv_profiles"))


def _cv_ranking(r: dict, profiles: list[dict], with_file: set[str]) -> list[dict]:
    return [{"profile": s["profile"], "profile_name": s["profile_name"], "score": s["score"],
             "has_file": s["profile"] in with_file} for s in fit.ranked(r, profiles)]


def with_fit(rows: list[dict], *, ranking: bool = False) -> list[dict]:
    """Adds the CV match result to offers (parameter cv=best|<profile id>|empty).

    ranking=True: also `cv_ranking` – all CV profiles from the best match
    (only for the returned page, not for the whole database).
    """
    which = request.args.get("cv", "")
    profiles = cv_profiles()
    cfg = config.load()
    fdays = followup_days(cfg)
    rule_names = rules.rule_names(cfg)
    req = requirements.normalize(cfg.get("requirements"))
    with_file = {p["id"] for p in profiles if cv_files.get(p["id"])} if ranking else set()
    for r in rows:
        r["fit"] = fit.best(r, profiles, which) if which and profiles else None
        if ranking:
            r["cv_ranking"] = _cv_ranking(r, profiles, with_file)
        r["contracts"] = unpack(r.get("contract"))
        r["voivodeships"] = unpack(r.get("voivodeship"))
        r["content_flags"] = rules.unpack_flags(r.get("content_flags"))
        r["rule_name"] = rule_names.get(r["rule_applied"], r["rule_applied"]) if r.get("rule_applied") else None
        # follow-up: days without a reply after applying (only once the threshold has passed)
        waited = _days_since(r.get("followup_at") or r.get("status_changed") or r.get("first_seen"))
        r["followup_due"] = waited if r.get("status") == "applied" and waited is not None and waited >= fdays else None
        r["has_text"] = bool(r.pop("page_text", None))  # the text itself: GET /api/offers/<uid>/text
        r["req_issues"] = requirements.check(r, req)  # broken "Wymagania" – only marked, never auto-rejected
    return rows


def query_offers(limit: int, offset: int, *, ranking: bool = False) -> tuple[list[dict], int]:
    """Offers for the filters of the current request.

    Plain pagination in SQL; when sorting / filtering by CV match we score all matching offers
    (the match is computed in Python, not SQL) and only then cut out the page.
    """
    min_fit = to_int(request.args.get("min_fit"))
    by_fit = request.args.get("sort") == "fit"
    if (by_fit or min_fit) and request.args.get("cv"):
        rows, _ = db.query_offers(**filters_from_request(), limit=ALL_ROWS, offset=0)
        rows = with_fit(rows)
        if min_fit:
            rows = [r for r in rows if r["fit"] and r["fit"]["score"] >= min_fit]
        if by_fit:
            rows.sort(key=lambda r: -(r["fit"]["score"] if r["fit"] else -1))
        page = rows[offset:offset + limit]
        if ranking:
            with_fit(page, ranking=True)
        return page, len(rows)
    rows, total = db.query_offers(**filters_from_request(), limit=limit, offset=offset)
    return with_fit(rows, ranking=ranking), total
