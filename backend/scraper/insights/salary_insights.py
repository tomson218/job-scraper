"""Typical monthly pay per job category and region, from the offers in the database."""
from __future__ import annotations

from statistics import median

from scraper.storage import db
from scraper.parsing import categories, regions
from scraper.common.predicates import is_present
from scraper.parsing.textutil import unpack

#: fewer offers with a salary than this say nothing about what is typical
MIN_OFFERS = 5
#: within this many percent of the typical pay an offer counts as typical
TYPICAL_WITHIN = 10
#: monthly PLN outside this range is treated as a mistake in the ad
PLAUSIBLE = (1_000, 200_000)

_SALARIES_SQL = ("SELECT category, voivodeship, salary_month_min, salary_month_max, salary_currency FROM offers "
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


def _category_of(offer: dict) -> str | None:
    """The job category of the offer – None for "Other" (too mixed to say what is typical)."""
    category = offer.get("category")
    return None if category == categories.OTHER else category


def _has_pay_and_category(pay, category) -> bool:
    return is_present(pay) and is_present(category)


def _typical(pays: dict[tuple, list[float]]) -> dict:
    return {key: {"typical": round(median(values)), "count": len(values)}
            for key, values in pays.items() if len(values) >= MIN_OFFERS}


def table(offers: list[dict]) -> dict:
    """{(category, region slug or None = everywhere): {"typical", "count"}} – only with enough offers."""
    pays: dict[tuple, list[float]] = {}
    for offer in offers:
        pay = _pay(offer)
        category = _category_of(offer)
        if not _has_pay_and_category(pay, category):
            continue
        for region in (None, *unpack(offer.get("voivodeship"))):
            pays.setdefault((category, region), []).append(pay)
    return _typical(pays)


#: what the table was last built from -> the table (rebuilding it on every page of offers cost most of the request)
_last_built: dict[tuple, dict] = {}


def _data_version(con) -> tuple:
    """Changes whenever offers are added or seen again – then the typical pay has to be counted again."""
    return tuple(con.execute("SELECT COUNT(*), MAX(last_seen) FROM offers").fetchone())


def load() -> dict:
    with db.connect() as con:
        key = (str(db.DB_PATH), _data_version(con))
        if key not in _last_built:
            _last_built.clear()
            _last_built[key] = table([dict(r) for r in con.execute(_SALARIES_SQL)])
    return _last_built[key]


def _verdict(difference: int) -> str:
    if difference > TYPICAL_WITHIN:
        return "above"
    if difference < -TYPICAL_WITHIN:
        return "below"
    return "typical"


def _region_name(region: str | None) -> str:
    return regions.VOIVODESHIPS.get(region, "all Poland")


def _typical_key(offer: dict, category: str, typical_pay: dict) -> tuple | None:
    """(category, region) of the offer's own region when it has enough offers, else (category, None) = all Poland."""
    keys = [(category, region) for region in (*unpack(offer.get("voivodeship")), None)]
    return next((k for k in keys if k in typical_pay), None)


def compare(offer: dict, typical_pay: dict) -> dict | None:
    """The offer against its category in its own region, or in all Poland when the region has too few offers."""
    pay = _pay(offer)
    category = _category_of(offer)
    if not _has_pay_and_category(pay, category):
        return None
    key = _typical_key(offer, category, typical_pay)
    if not key:
        return None
    found = typical_pay[key]
    difference = round((pay / found["typical"] - 1) * 100)
    return {"verdict": _verdict(difference), "difference": difference, "group": categories.name_of(category),
            "region": _region_name(key[1]), **found}


def report() -> list[dict]:
    """Rows for the Market view: categories in display order, all Poland first, then the biggest regions."""
    typical_pay = load()
    order = [c["key"] for c in categories.tree()]
    keys = sorted(typical_pay, key=lambda k: (order.index(k[0]), k[1] is not None, -typical_pay[k]["count"]))
    return [{"group": categories.name_of(category), "region": _region_name(region), **typical_pay[(category, region)]}
            for category, region in keys]
