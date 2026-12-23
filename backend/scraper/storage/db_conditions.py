"""Named SQL conditions on the offers table shared by the offer queries (list filters, tabs, counts, statistics)."""

#: the "To review" tab: everything not rejected, hidden or expired
ACTIVE_SQL = "status NOT IN ('rejected','hidden','expired')"
#: "remote from Poland": remote work is possible and the location is not abroad-only
REMOTE_PL = "(remote=1 AND COALESCE(abroad,0)=0)"
#: the "Remote" tab: remote offers without rejected / hidden (applied ones are hidden by the hide_applied filter)
REMOTE_TAB = f"{ACTIVE_SQL} AND {REMOTE_PL}"
#: offers already applied to (also those with an interview)
APPLIED_SQL = "status IN ('applied','interview')"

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

#: sort parameter -> ORDER BY (unknown values sort like "newest")
ORDER_BY = {
    "newest": "COALESCE(NULLIF(published_at,''), first_seen) DESC",
    "seen": "first_seen DESC",
    "salary": "COALESCE(salary_month_max, salary_month_min, 0) DESC",
    "company": "company COLLATE NOCASE ASC",
    "distance": "travel_km IS NULL, travel_km ASC",
}
