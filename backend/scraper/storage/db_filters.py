"""Offer list filters -> SQL conditions, their arguments and the sort order."""
from __future__ import annotations

import json

from scraper.parsing import categories as job_categories
from scraper.storage import category_index
from scraper.storage.db_conditions import ACTIVE_SQL, APPLIED_SQL, OTHER_BOARD_COPY, ORDER_BY, REMOTE_PL, REMOTE_TAB
from scraper.storage.db_time import ago as _ago

#: note phrases that mark an offer as reviewed: the panel's "Reviewed" preset and the older Polish "Przejrzane"
REVIEWED_NOTES = ("%reviewed%", "%przejrzan%")
_REVIEWED_SQL = "(" + " OR ".join("note LIKE ?" for _ in REVIEWED_NOTES) + ")"
LEVEL_RANK = {"junior": 1, "mid": 2, "senior": 3}


def is_reviewed_wanted(reviewed: str) -> bool:
    return reviewed == "1"


def is_unreviewed_wanted(reviewed: str) -> bool:
    return reviewed == "0"


def _packed_any_sql(column: str, values: list[str], args: list) -> str:
    """`column` (packed ',a,b,') holds any of `values`; "none" = the column is empty (not stated)."""
    parts = []
    for v in values:
        if v == "none":
            parts.append(f"COALESCE({column},'')=''")
        else:
            parts.append(f"{column} LIKE ?")
            args.append(f"%,{v},%")
    return "(" + " OR ".join(parts) + ")"


#: English filter values: a / b / c (A1–A2, B1–B2, C1–C2) and "none" (not stated, or the page not read yet)
ENGLISH_VALUES = ("a", "b", "c", "none")


def _english_sql(levels: list[str], args: list) -> str:
    """Required English is any of `levels`; e.g. ['b', 'c'] = B1–C2."""
    parts = []
    for level in levels:
        if level == "none":
            parts.append("COALESCE(english,'')=''")
        elif level in ENGLISH_VALUES:
            parts.append("english=?")
            args.append(level)
    return "(" + (" OR ".join(parts) or "0") + ")"


#: the status tabs that are a fixed condition (no argument)
_STATUS_SQL = {"active": ACTIVE_SQL, "remote": REMOTE_TAB, "starred": "starred=1"}
#: words searched for in these columns (any of them)
_TEXT_COLUMNS = ("title", "company", "location", "tags", "note", "page_text")
_TEXT_SQL = "(" + " OR ".join(f"{c} LIKE ?" for c in _TEXT_COLUMNS) + ")"


def _placeholders(values: list) -> str:
    return ",".join("?" * len(values))


def is_single_status(status: str) -> bool:
    """A plain status (new, applied...) rather than a tab with its own condition or "all"."""
    return bool(status) and status != "all"


def is_level_capped(max_level: int) -> bool:
    return 0 < max_level < 3


# Every filter below appends its conditions to `where` and their arguments to `args`, in this order.

def _status_filter(f: dict, where: list[str], args: list) -> None:
    status = f["status"]
    if status in _STATUS_SQL:
        where.append(_STATUS_SQL[status])
    elif status == "fresh":
        where.append("status='new' AND first_seen > ?")
        args.append(f["since"] or "")
    elif is_single_status(status):
        where.append("status=?")
        args.append(status)


def _text_filter(f: dict, where: list[str], args: list) -> None:
    for word in f["q"].split():
        where.append(_TEXT_SQL)
        args += [f"%{word}%"] * len(_TEXT_COLUMNS)


def _source_filter(f: dict, where: list[str], args: list) -> None:
    if f["sources"]:
        where.append(f"source IN ({_placeholders(f['sources'])})")
        args += f["sources"]


def _levels_filter(f: dict, where: list[str], args: list) -> None:
    if f["levels"]:
        chosen = ["" if level == "unknown" else level for level in f["levels"]]
        where.append(f"COALESCE(level,'') IN ({_placeholders(chosen)})")
        args += chosen


def _max_level_filter(f: dict, where: list[str], args: list) -> None:
    if is_level_capped(f["max_level"]):
        allowed = [level for level, rank in LEVEL_RANK.items() if rank <= f["max_level"]]
        allowed += [""] if f["level_unknown"] else []
        where.append(f"COALESCE(level,'') IN ({_placeholders(allowed)})")
        args += allowed
    elif not f["level_unknown"]:
        where.append("COALESCE(level,'') != ''")


#: (remote, hybrid) -> the work mode condition
_WORK_MODE_SQL = {(True, True): "(remote=1 OR work_mode='hybrid')", (True, False): "remote=1",
                  (False, True): "work_mode='hybrid'"}


def _work_mode_filter(f: dict, where: list[str], args: list) -> None:
    condition = _WORK_MODE_SQL.get((bool(f["remote"]), bool(f["hybrid"])))
    if condition:
        where.append(condition)
    if f["no_abroad"]:
        where.append("COALESCE(abroad,0)=0")


def _experience_filter(f: dict, where: list[str], args: list) -> None:
    if f["exp"] == "unknown":
        where.append("req_years IS NULL")
    elif f["exp"].isdigit():
        where.append("req_years <= ?")
        args.append(int(f["exp"]))


def _category_columns_filter(chosen: list[str], where: list[str], args: list) -> None:
    where.append(f"(category IN ({_placeholders(chosen)}) OR subcategory IN ({_placeholders(chosen)}))")
    args += [*chosen, *chosen]


def _category_filter(f: dict, where: list[str], args: list) -> None:
    """Categories / subcategories – any one is enough. The matching offers come from the Redis index
    (scraper/storage/category_index.py); with Redis off the category columns are compared."""
    chosen = job_categories.keys_in(f["categories"] or [])
    uids = category_index.get().uids(chosen)
    if uids is not None:
        where.append("uid IN (SELECT value FROM json_each(?))")
        args.append(json.dumps(uids))
    elif chosen:
        _category_columns_filter(chosen, where, args)


def _commute_filter(f: dict, where: list[str], args: list) -> None:
    if f["max_km"]:
        where.append("travel_km <= ?")
        args.append(f["max_km"])
    if f["max_minutes"]:
        where.append("travel_min <= ?")
        args.append(f["max_minutes"])
    if f["english"]:
        where.append(_english_sql(f["english"], args))


def _application_filter(f: dict, where: list[str], args: list) -> None:
    if f["followup_only"]:
        where.append("status='applied' AND COALESCE(followup_at, status_changed, first_seen) < ?")
        args.append(_ago(f["followup_days"]))
    if f["hide_applied"]:
        where.append(f"NOT {APPLIED_SQL}")


def _reviewed_filter(f: dict, where: list[str], args: list) -> None:
    """The note says "Reviewed" / "Przejrzane" (reviewed=1) or does not (reviewed=0)."""
    if is_reviewed_wanted(f["reviewed"]):
        where.append(_REVIEWED_SQL)
        args += REVIEWED_NOTES
    elif is_unreviewed_wanted(f["reviewed"]):
        where.append(f"NOT COALESCE({_REVIEWED_SQL}, 0)")
        args += REVIEWED_NOTES


def _listing_filter(f: dict, where: list[str], args: list) -> None:
    if f["salary_only"]:
        where.append("salary_min IS NOT NULL")
    if f["keyword"]:
        where.append("keywords LIKE ?")
        args.append(f"%{f['keyword']}%")
    if f["days"]:
        where.append("first_seen >= ?")
        args.append(_ago(int(f["days"])))


def _contract_filter(f: dict, where: list[str], args: list) -> None:
    if f["contracts"]:
        where.append(_packed_any_sql("contract", f["contracts"], args))
    if f["employment"]:
        where.append(_packed_any_sql("employment", f["employment"], args))
    if f["hide_b2b_only"]:
        where.append("COALESCE(contract,'') != ',b2b,'")


def _region_filter(f: dict, where: list[str], args: list) -> None:
    if not f["voivodeships"]:
        return
    parts = ["voivodeship LIKE ?" for _ in f["voivodeships"]]
    args += [f"%,{v},%" for v in f["voivodeships"]]
    parts += [REMOTE_PL] if f["with_remote"] else []
    where.append("(" + " OR ".join(parts) + ")")


def _hides_dead(f: dict) -> bool:
    """"Hide expired" – except on the "Expired" tab, which lists exactly those offers."""
    return f["hide_dead"] and f["status"] != "expired"


def _state_filter(f: dict, where: list[str], args: list) -> None:
    if _hides_dead(f):
        where.append("COALESCE(alive,'') != 'dead'")
    if f["section"]:   # a section of the user (checked by the API) or -1 = a section that matches nothing
        where.append("uid IN (SELECT uid FROM offer_section_items WHERE section_id=?)")
        args.append(f["section"])


#: applied in this order – the order of `where` must match the order of `args`
_FILTERS = (_status_filter, _text_filter, _source_filter, _levels_filter, _max_level_filter, _work_mode_filter,
            _experience_filter, _category_filter, _commute_filter, _application_filter, _reviewed_filter,
            _listing_filter, _contract_filter, _region_filter, _state_filter)


def build_query(*, q: str = "", sources: list[str] | None = None, status: str = "active",
                levels: list[str] | None = None, remote: bool = False, salary_only: bool = False,
                keyword: str = "", since: str = "", days: int = 0, sort: str = "newest",
                contracts: list[str] | None = None, hide_b2b_only: bool = False,
                employment: list[str] | None = None, max_minutes: int = 0, english: list[str] | None = None,
                voivodeships: list[str] | None = None, with_remote: bool = False,
                max_level: int = 0, level_unknown: bool = True, hide_dead: bool = False,
                hybrid: bool = False, no_abroad: bool = False, exp: str = "", categories: list[str] | None = None,
                followup_days: int = 14, followup_only: bool = False, max_km: int = 0, reviewed: str = "",
                hide_applied: bool = False, section: int = 0) -> tuple[list[str], list, str]:
    """(WHERE conditions, their arguments, ORDER BY) for the offer list filters."""
    f = dict(locals())
    where, args = ["dup_of IS NULL", f"NOT {OTHER_BOARD_COPY}"], []
    for apply_filter in _FILTERS:
        apply_filter(f, where, args)
    return where, args, ORDER_BY.get(sort, ORDER_BY["newest"])
