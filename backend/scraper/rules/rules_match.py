"""Does an offer match a rule or a blacklist.

Each condition is a separate predicate (o, w, ctx) -> bool. A condition the rule does not set always matches.
New condition = new function appended to CONDITIONS (no changes to the others).
"""
from __future__ import annotations

from scraper.storage import db
from scraper.parsing import categories as job_categories
from scraper.parsing import geo
from scraper.parsing.textutil import unpack


def _has_any(text: str, needles: list[str]) -> str:
    return next((n for n in needles if db.text_has(text, n)), "")


def is_phrase_in_offer(o: dict, phrase: str) -> bool:
    return is_phrase_in_content(o, phrase) or is_phrase_in_listing(o, phrase)


def _phrase_hit(o: dict, phrases: list[str]) -> str:
    return next((p for p in phrases if is_phrase_in_offer(o, p)), "")


def blacklist_hit(o: dict, bl: dict) -> tuple[str, str]:
    """(blacklist rule id, what matched) or ("", "")."""
    if hit := _has_any(o.get("title") or "", bl["titles"]):
        return "bl_title", hit
    if hit := _has_any(o.get("company") or "", bl["companies"]):
        return "bl_company", hit
    hit = _phrase_hit(o, bl["phrases"])
    return ("bl_phrase", hit) if hit else ("", "")


def is_phrase_in_content(o: dict, phrase: str) -> bool:
    """Phrase found in the offer content during the liveness check."""
    return geo.norm(phrase) in {geo.norm(f) for f in unpack_flags(o.get("content_flags"))}


def is_phrase_in_listing(o: dict, phrase: str) -> bool:
    """Phrase in the title or tags from the offer list."""
    return db.text_has(" | ".join([o.get("title") or "", o.get("tags") or ""]), phrase)


def unpack_flags(v) -> list[str]:
    return [x.strip() for x in (v or "").split(",") if x.strip()]


def _voivodeships(o: dict) -> set[str]:
    return set(unpack(o.get("voivodeship")))


def _contracts(o: dict) -> set[str]:
    return set(unpack(o.get("contract")))


def is_remote_from_poland(o: dict) -> bool:
    return bool(o.get("remote")) and not o.get("abroad")


def is_in_voivodeships(o: dict, voivodeships: list[str]) -> bool:
    return bool(_voivodeships(o) & set(voivodeships))


def is_within_km(o: dict, max_km: int) -> bool:
    return o.get("travel_km") is not None and float(o["travel_km"]) <= max_km


def has_distance_condition(w: dict) -> bool:
    return w.get("max_km") is not None


def has_location_condition(w: dict) -> bool:
    return w["remote"] or bool(w["voi"]) or w["my_voi"] or has_distance_condition(w)


def is_remote_match(o: dict, w: dict):
    return w["remote"] and is_remote_from_poland(o)


def is_my_region_match(o: dict, w: dict, ctx: dict):
    return w["my_voi"] and is_in_voivodeships(o, ctx["my_voi"])


def is_distance_match(o: dict, w: dict) -> bool:
    return has_distance_condition(w) and is_within_km(o, w["max_km"])


def matches_location(o: dict, w: dict, ctx: dict) -> bool:
    """Location: one of the set conditions is enough (OR)."""
    if not has_location_condition(w):
        return True
    return (is_remote_match(o, w) or is_in_voivodeships(o, w["voi"]) or is_my_region_match(o, w, ctx)
            or is_distance_match(o, w))


def has_only_contracts(o: dict, allowed: list[str]) -> bool:
    contracts = _contracts(o)
    return bool(contracts) and contracts <= set(allowed)


def matches_contract_only(o: dict, w: dict, ctx: dict) -> bool:
    return not w["contract_only"] or has_only_contracts(o, w["contract_only"])


def matches_contract_any(o: dict, w: dict, ctx: dict) -> bool:
    return not w["contract_any"] or bool(_contracts(o) & set(w["contract_any"]))


def matches_levels(o: dict, w: dict, ctx: dict) -> bool:
    return not w["levels"] or (o.get("level") or "unknown") in w["levels"]


def is_years_known(o: dict) -> bool:
    return o.get("req_years") is not None


def is_senior(o: dict) -> bool:
    return (o.get("level") or "") == "senior"


def matches_years(o: dict, w: dict, ctx: dict) -> bool:
    """Known years – at most max_years; unknown – any position except senior."""
    if w["max_years"] is None:
        return True
    if is_years_known(o):
        return float(o["req_years"]) <= w["max_years"]
    return not is_senior(o)


def matches_title(o: dict, w: dict, ctx: dict) -> bool:
    return not w["title_any"] or bool(_has_any(o.get("title") or "", w["title_any"]))


def matches_company(o: dict, w: dict, ctx: dict) -> bool:
    return not w["company_any"] or bool(_has_any(o.get("company") or "", w["company_any"]))


def matches_source(o: dict, w: dict, ctx: dict) -> bool:
    return not w["sources"] or o.get("source") in w["sources"]


def _salary(o: dict) -> float:
    return o.get("salary_month_max") or o.get("salary_month_min") or 0


def matches_salary(o: dict, w: dict, ctx: dict) -> bool:
    return not w["min_salary"] or _salary(o) >= w["min_salary"]


def matches_categories(o: dict, w: dict, ctx: dict) -> bool:
    """Job categories / subcategories – any one is enough."""
    return not w["categories"] or job_categories.matches(o.get("category"), o.get("subcategory"), w["categories"])


#: what an offer that does not state it counts as in the English / working time conditions
NOT_STATED = "none"


def _english(o: dict) -> str:
    """a / b / c, or "none" when the offer does not state it (or its page was not read yet)."""
    return o.get("english") or NOT_STATED


def matches_english(o: dict, w: dict, ctx: dict) -> bool:
    return not w["english"] or _english(o) in w["english"]


def _employment(o: dict) -> set[str]:
    """{'full', 'part'}, or {"none"} when the offer does not state its working time."""
    return set(unpack(o.get("employment"))) or {NOT_STATED}


def matches_employment(o: dict, w: dict, ctx: dict) -> bool:
    return not w["employment"] or bool(_employment(o) & set(w["employment"]))


def is_remote_from_abroad(o: dict) -> bool:
    return bool(o.get("remote")) and bool(o.get("abroad"))


def matches_abroad_remote(o: dict, w: dict, ctx: dict) -> bool:
    return not w["abroad_remote"] or is_remote_from_abroad(o)


CONDITIONS = (matches_location, matches_contract_only, matches_contract_any, matches_levels, matches_years,
              matches_title, matches_company, matches_source, matches_salary, matches_categories, matches_english,
              matches_employment, matches_abroad_remote)


def matches(o: dict, rule: dict, ctx: dict) -> bool:
    """Whether the offer meets all the rule's conditions."""
    return all(cond(o, rule["when"], ctx) for cond in CONDITIONS)


def decide(o: dict, rules: list[dict], bl: dict, ctx: dict) -> tuple[str, dict] | None:
    """First matching rule: (id, action) or None."""
    rid, _ = blacklist_hit(o, bl)
    if rid:
        return rid, {"status": "hidden"}
    for r in rules:
        if r["enabled"] and matches(o, r, ctx):
            return r["id"], r["action"]
    return None
