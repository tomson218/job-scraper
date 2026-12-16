"""Offer list filters -> SQL conditions, their arguments and the sort order."""
from __future__ import annotations

from scraper.parsing import geo
from scraper.storage.db_time import ago as _ago

#: "remote from Poland": remote work is possible and the location is not abroad-only
REMOTE_PL = "(remote=1 AND COALESCE(abroad,0)=0)"
#: the "Remote" tab: remote offers without rejected / hidden (applied ones are hidden by the hide_applied filter)
REMOTE_TAB = f"status NOT IN ('rejected','hidden') AND {REMOTE_PL}"
#: offers already applied to (also those with an interview)
APPLIED_SQL = "status IN ('applied','interview')"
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


#: copies found within this many days of each other are one posting; a later one is a repost (scraper/offers/reposts.py)
CROSS_POST_DAYS = 14
#: the same offer on several job boards is one card: an untouched copy (new, no star) is left out when a copy from
#: another board, found earlier but at most CROSS_POST_DAYS before it, is not expired – that board is listed under
#: "also on" of the card that stays. A copy found later than that is a repost and keeps its own card (and badge).
OTHER_BOARD_COPY = (
    "(COALESCE(dup_key,'') != '' AND status = 'new' AND starred = 0 AND EXISTS ("
    "SELECT 1 FROM main.offers s WHERE s.dup_key = offers.dup_key AND s.source != offers.source "
    "AND s.dup_of IS NULL AND COALESCE(s.alive,'') != 'dead' "
    f"AND s.first_seen >= strftime('%Y-%m-%dT%H:%M:%S+00:00', offers.first_seen, '-{CROSS_POST_DAYS} days') "
    "AND (s.first_seen < offers.first_seen OR (s.first_seen = offers.first_seen AND s.uid < offers.uid))))"
)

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


def build_query(*, q: str = "", sources: list[str] | None = None, status: str = "active",
                levels: list[str] | None = None, remote: bool = False, salary_only: bool = False,
                keyword: str = "", since: str = "", days: int = 0, sort: str = "newest",
                contracts: list[str] | None = None, hide_b2b_only: bool = False,
                employment: list[str] | None = None, max_minutes: int = 0, english: list[str] | None = None,
                voivodeships: list[str] | None = None, with_remote: bool = False,
                max_level: int = 0, level_unknown: bool = True, hide_dead: bool = False,
                hybrid: bool = False, no_abroad: bool = False, exp: str = "", group: list[str] | None = None,
                followup_days: int = 14, followup_only: bool = False, max_km: int = 0, reviewed: str = "",
                hide_applied: bool = False, section: int = 0) -> tuple[list[str], list, str]:
    where, args = ["dup_of IS NULL", f"NOT {OTHER_BOARD_COPY}"], []
    if status == "active":
        where.append("status NOT IN ('rejected','hidden')")
    elif status == "remote":
        where.append(REMOTE_TAB)
    elif status == "starred":
        where.append("starred=1")
    elif status == "fresh":
        where.append("status='new' AND first_seen > ?")
        args.append(since or "")
    elif status and status != "all":
        where.append("status=?")
        args.append(status)
    if q:
        for word in q.split():
            where.append("(title LIKE ? OR company LIKE ? OR location LIKE ? OR tags LIKE ? OR note LIKE ? "
                         "OR page_text LIKE ?)")
            args += [f"%{word}%"] * 6
    if sources:
        where.append(f"source IN ({','.join('?' * len(sources))})")
        args += sources
    if levels:
        lv = [l if l != "unknown" else "" for l in levels]
        where.append(f"COALESCE(level,'') IN ({','.join('?' * len(lv))})")
        args += lv
    if max_level and max_level < 3:
        ok = [l for l, r in LEVEL_RANK.items() if r <= max_level] + ([""] if level_unknown else [])
        where.append(f"COALESCE(level,'') IN ({','.join('?' * len(ok))})")
        args += ok
    elif not level_unknown:
        where.append("COALESCE(level,'') != ''")
    if remote and hybrid:
        where.append("(remote=1 OR work_mode='hybrid')")
    elif remote:
        where.append("remote=1")
    elif hybrid:
        where.append("work_mode='hybrid'")
    if no_abroad:
        where.append("COALESCE(abroad,0)=0")
    if exp == "unknown":
        where.append("req_years IS NULL")
    elif exp.isdigit():
        where.append("req_years <= ?")
        args.append(int(exp))
    if group is not None:   # job group: the title contains any of the patterns (empty list = nothing)
        where.append("(" + (" OR ".join("pnorm(title) LIKE ?" for _ in group) or "0") + ")")
        args += [f"% {geo.norm(g)}%" for g in group]
    if max_km:
        where.append("travel_km <= ?")
        args.append(max_km)
    if max_minutes:
        where.append("travel_min <= ?")
        args.append(max_minutes)
    if english:
        where.append(_english_sql(english, args))
    if followup_only:
        where.append("status='applied' AND COALESCE(followup_at, status_changed, first_seen) < ?")
        args.append(_ago(followup_days))
    if hide_applied:
        where.append(f"NOT {APPLIED_SQL}")
    if is_reviewed_wanted(reviewed):     # the note says "Reviewed" / "Przejrzane"
        where.append(_REVIEWED_SQL)
        args += REVIEWED_NOTES
    elif is_unreviewed_wanted(reviewed):
        where.append(f"NOT COALESCE({_REVIEWED_SQL}, 0)")
        args += REVIEWED_NOTES
    if salary_only:
        where.append("salary_min IS NOT NULL")
    if keyword:
        where.append("keywords LIKE ?")
        args.append(f"%{keyword}%")
    if days:
        where.append("first_seen >= ?")
        args.append(_ago(int(days)))
    if contracts:
        where.append(_packed_any_sql("contract", contracts, args))
    if employment:
        where.append(_packed_any_sql("employment", employment, args))
    if hide_b2b_only:
        where.append("COALESCE(contract,'') != ',b2b,'")
    if voivodeships:
        parts = []
        for v in voivodeships:
            parts.append("voivodeship LIKE ?")
            args.append(f"%,{v},%")
        if with_remote:
            parts.append(REMOTE_PL)
        where.append("(" + " OR ".join(parts) + ")")
    if hide_dead:
        where.append("COALESCE(alive,'') != 'dead'")
    if section:   # a section of the user (checked by the API) or -1 = a section that matches nothing
        where.append("uid IN (SELECT uid FROM offer_section_items WHERE section_id=?)")
        args.append(section)
    order = {
        "newest": "COALESCE(NULLIF(published_at,''), first_seen) DESC",
        "seen": "first_seen DESC",
        "salary": "COALESCE(salary_month_max, salary_month_min, 0) DESC",
        "company": "company COLLATE NOCASE ASC",
        "distance": "travel_km IS NULL, travel_km ASC",
    }.get(sort, "COALESCE(NULLIF(published_at,''), first_seen) DESC")
    return where, args, order
