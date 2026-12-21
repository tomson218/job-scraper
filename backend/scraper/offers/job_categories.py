"""The job categories as the panel shows them: the tree of scraper/parsing/categories.py with how many of the
account's active offers (not rejected, hidden or expired) are in each category and subcategory."""
from __future__ import annotations

from collections import Counter

from scraper.parsing import categories
from scraper.storage import db
from scraper.storage.db_conditions import ACTIVE_SQL

_COUNTS_SQL = ("SELECT category, subcategory, COUNT(*) AS n FROM {source} "
               f"WHERE dup_of IS NULL AND {ACTIVE_SQL} GROUP BY category, subcategory")


def _counts(user_id: int) -> Counter:
    """{category or subcategory key: number of active offers} – an offer counts in both of its keys."""
    out: Counter = Counter()
    with db.connect() as con:
        for category, subcategory, n in con.execute(_COUNTS_SQL.format(source=db.offers_of(user_id))):
            out.update(dict.fromkeys(filter(None, (category, subcategory)), n))
    return out


def tree_with_counts(user_id: int) -> list[dict]:
    """[{key, name, count, subcategories: [{key, name, count}]}] in display order."""
    counts = _counts(user_id)
    return [{**c, "count": counts.get(c["key"], 0),
             "subcategories": [{**s, "count": counts.get(s["key"], 0)} for s in c["subcategories"]]}
            for c in categories.tree()]
