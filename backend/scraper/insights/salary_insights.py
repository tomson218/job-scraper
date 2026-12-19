"""Typical monthly pay per job title group and region, from the offers in the database."""
from __future__ import annotations

import json
from statistics import median

from scraper.storage import db
from scraper.parsing import geo
from scraper.common.predicates import is_present
from scraper.parsing.textutil import unpack

#: fewer offers with a salary than this say nothing about what is typical
MIN_OFFERS = 5
#: within this many percent of the typical pay an offer counts as typical
TYPICAL_WITHIN = 10
#: monthly PLN outside this range is treated as a mistake in the ad
PLAUSIBLE = (1_000, 200_000)

_SALARIES_SQL = ("SELECT title, voivodeship, salary_month_min, salary_month_max, salary_currency FROM offers "
                 "WHERE dup_of IS NULL AND COALESCE(abroad, 0)=0 AND salary_month_min IS NOT NULL")


def _is_pln(offer: dict) -> bool:
    return (offer.get("salary_currency") or "PLN").upper() == "PLN"


def _is_plausible(pay: float) -> bool:
    low, high = PLAUSIBLE
    return low <= pay <= high


def _pay(offer: dict) -> float | None:
    """The middle of the monthly range in PLN, None when it cannot be compared."""
    low = offer.get("salary_month_min")
    if not (is_present(low) and _is_pln(offer)):
        return None
    middle = (low + (offer.get("salary_month_max") or low)) / 2
    return middle if _is_plausible(middle) else None


def _matches(title: str, group: dict) -> bool:
    return any(db.text_has(title, pattern) for pattern in group["patterns"])


def _group_of(offer: dict, groups: list[dict]) -> str | None:
    """The first job title group (in the order of the settings) the title belongs to."""
    return next((g["name"] for g in groups if _matches(offer.get("title") or "", g)), None)


def has_pay_and_group(pay, group) -> bool:
    return is_present(pay) and is_present(group)


def _typical(pays: dict[tuple, list[float]]) -> dict:
    return {key: {"typical": round(median(values)), "count": len(values)}
            for key, values in pays.items() if len(values) >= MIN_OFFERS}


def table(offers: list[dict], groups: list[dict]) -> dict:
    """{(group, region slug or None = everywhere): {"typical", "count"}} – only with enough offers."""
    pays: dict[tuple, list[float]] = {}
    for offer in offers:
        pay = _pay(offer)
        group = _group_of(offer, groups)
        if not has_pay_and_group(pay, group):
            continue
        for region in (None, *unpack(offer.get("voivodeship"))):
            pays.setdefault((group, region), []).append(pay)
    return _typical(pays)


#: what the table was last built from -> the table (rebuilding it on every page of offers cost most of the request)
_last_built: dict[tuple, dict] = {}


def _data_version(con) -> tuple:
    """Changes whenever offers are added or seen again – then the typical pay has to be counted again."""
    return tuple(con.execute("SELECT COUNT(*), MAX(last_seen) FROM offers").fetchone())


def load(groups: list[dict]) -> dict:
    with db.connect() as con:
        key = (str(db.DB_PATH), json.dumps(groups, sort_keys=True), _data_version(con))
        if key not in _last_built:
            _last_built.clear()
            _last_built[key] = table([dict(r) for r in con.execute(_SALARIES_SQL)], groups)
    return _last_built[key]


def _verdict(difference: int) -> str:
    if difference > TYPICAL_WITHIN:
        return "above"
    if difference < -TYPICAL_WITHIN:
        return "below"
    return "typical"


def _region_name(region: str | None) -> str:
    return geo.VOIVODESHIPS.get(region, "all Poland")


def _typical_key(offer: dict, group: str, typical_pay: dict) -> tuple | None:
    """(group, region) of the offer's own region when it has enough offers, else (group, None) = all Poland."""
    keys = [(group, region) for region in (*unpack(offer.get("voivodeship")), None)]
    return next((k for k in keys if k in typical_pay), None)


def compare(offer: dict, groups: list[dict], typical_pay: dict) -> dict | None:
    """The offer against its group in its own region, or in all Poland when the region has too few offers."""
    pay = _pay(offer)
    group = _group_of(offer, groups)
    if not has_pay_and_group(pay, group):
        return None
    key = _typical_key(offer, group, typical_pay)
    if not key:
        return None
    found = typical_pay[key]
    difference = round((pay / found["typical"] - 1) * 100)
    return {"verdict": _verdict(difference), "difference": difference, "group": group,
            "region": _region_name(key[1]), **found}


def report(groups: list[dict]) -> list[dict]:
    """Rows for the Market view: groups in the order of the settings, all Poland first, then the biggest regions."""
    typical_pay = load(groups)
    order = [g["name"] for g in groups]
    keys = sorted(typical_pay, key=lambda k: (order.index(k[0]), k[1] is not None, -typical_pay[k]["count"]))
    return [{"group": group, "region": _region_name(region), **typical_pay[(group, region)]}
            for group, region in keys]
