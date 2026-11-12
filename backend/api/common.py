"""Wspólne dla modułów API: parsowanie filtrów z URL, dopasowanie do CV, zapytanie o oferty."""
from __future__ import annotations

from flask import request

from scraper import config, cv_files, db, fit
from scraper.models import unpack

STATUSES = ("new", "interesting", "applied", "rejected", "hidden")
MAX_PAGE_SIZE = 1000
ALL_ROWS = 100_000


def to_int(v, default: int = 0) -> int:
    try:
        return int(v)
    except (TypeError, ValueError):
        return default


def filters_from_request() -> dict:
    """Parametry zapytania (?status=&q=&sources=a,b&...) -> argumenty db.query_offers."""
    a = request.args
    split = lambda k: [x for x in a.get(k, "").split(",") if x]  # noqa: E731
    sort = a.get("sort", "newest")
    return dict(q=a.get("q", "").strip(), sources=split("sources"), status=a.get("status", "active"),
                levels=split("levels"), remote=a.get("remote") == "1", salary_only=a.get("salary") == "1",
                keyword=a.get("keyword", ""), since=db.get_meta("last_seen_at", "") or "",
                days=to_int(a.get("days")), sort="newest" if sort == "fit" else sort,
                contracts=split("contracts"), hide_b2b_only=a.get("nob2b") == "1",
                voivodeships=split("voi"), with_remote=a.get("voi_remote") == "1",
                max_level=to_int(a.get("max_level")), level_unknown=a.get("level_unknown", "1") == "1",
                hide_dead=a.get("hide_dead") == "1")


def cv_profiles() -> list[dict]:
    return fit.normalize_profiles(config.load().get("cv_profiles"))


def _cv_ranking(r: dict, profiles: list[dict], with_file: set[str]) -> list[dict]:
    return [{"profile": s["profile"], "profile_name": s["profile_name"], "score": s["score"],
             "has_file": s["profile"] in with_file} for s in fit.ranked(r, profiles)]


def with_fit(rows: list[dict], *, ranking: bool = False) -> list[dict]:
    """Dopisuje do ofert wynik dopasowania do CV (parametr cv=best|<id profilu>|pusty).

    ranking=True: także `cv_ranking` – wszystkie profile CV od najlepiej pasującego
    (tylko dla zwracanej strony, nie dla całej bazy).
    """
    which = request.args.get("cv", "")
    profiles = cv_profiles()
    with_file = {p["id"] for p in profiles if cv_files.get(p["id"])} if ranking else set()
    for r in rows:
        r["fit"] = fit.best(r, profiles, which) if which and profiles else None
        if ranking:
            r["cv_ranking"] = _cv_ranking(r, profiles, with_file)
        r["contracts"] = unpack(r.get("contract"))
        r["voivodeships"] = unpack(r.get("voivodeship"))
    return rows


def query_offers(limit: int, offset: int, *, ranking: bool = False) -> tuple[list[dict], int]:
    """Oferty dla filtrów z bieżącego żądania.

    Zwykłe stronicowanie w SQL; przy sortowaniu / filtrze po dopasowaniu do CV liczymy wynik dla wszystkich
    pasujących ofert (dopasowanie liczy Python, nie SQL) i dopiero potem tniemy na stronę.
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
