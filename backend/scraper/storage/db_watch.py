"""The offers the user follows (starred, interesting) – for checking whether they are still online."""
from __future__ import annotations

from scraper.storage import db

#: group name -> SQL condition; rejected and hidden offers are not followed any more
GROUPS = {
    "starred": "starred=1",
    "interesting": "status='interesting'",
}
_COLUMNS = "uid, title, company, url, alive, alive_note, alive_checked"


def is_known_group(group: str) -> bool:
    return group in GROUPS


def followed(group: str, user_id: int) -> list[dict]:
    """`user_id`'s main offers of the group (collapsed copies are left out), the newest first."""
    with db.connect() as con:
        rows = con.execute(
            f"SELECT {_COLUMNS} FROM {db.offers_of(user_id)} WHERE dup_of IS NULL AND status NOT IN ('rejected','hidden') "
            f"AND {GROUPS[group]} ORDER BY first_seen DESC").fetchall()
        return [dict(r) for r in rows]


def by_uids(uids: list[str]) -> list[dict]:
    """The same columns after the check, in the order of `uids`."""
    with db.connect() as con:
        marks = ",".join("?" * len(uids))
        rows = {r["uid"]: dict(r) for r in con.execute(f"SELECT {_COLUMNS} FROM offers WHERE uid IN ({marks})", uids)}
    return [rows[uid] for uid in uids if uid in rows]
