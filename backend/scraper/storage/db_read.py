"""Reading offers as one account sees them: a page of the list (with related copies) and the panel counters."""
from __future__ import annotations

import sqlite3

from scraper.offers import reposts
from scraper.parsing.textutil import unpack
from scraper.storage import db
from scraper.storage.db_conditions import APPLIED_SQL, REMOTE_TAB
from scraper.storage.db_filters import build_query
from scraper.storage.db_time import ago as _ago

def query_offers(user_id: int, *, limit: int = 300, offset: int = 0, **filters) -> tuple[list[dict], int]:
    """A page of offers as `user_id` sees them and the total number of matches; `filters` as in build_query."""
    where, args, order = build_query(**filters)
    sql_where = ("WHERE " + " AND ".join(where)) if where else ""
    source = db.offers_of(user_id)
    with db.connect() as con:
        total = con.execute(f"SELECT COUNT(*) FROM {source} {sql_where}", args).fetchone()[0]
        rows = con.execute(f"SELECT * FROM {source} {sql_where} ORDER BY {order} LIMIT ? OFFSET ?",
                           (*args, limit, offset)).fetchall()
        offers = [dict(r) for r in rows]
        _attach_related(con, user_id, offers)
    return offers, total


#: most values in one SQL "IN (...)"
_CHUNK = 500


def _chunks(values: list) -> list[list]:
    return [values[i:i + _CHUNK] for i in range(0, len(values), _CHUNK)]


def _copies_by_key(con: sqlite3.Connection, user_id: int, offers: list[dict]) -> dict[str, list]:
    """Every main offer sharing a dup_key with the page's offers (the same offer on other boards, reposts)."""
    copies: dict[str, list] = {}
    for chunk in _chunks(list({o["dup_key"] for o in offers if o["dup_key"]})):
        for r in con.execute(f"SELECT dup_key, source, url, location, status, applied_cv, alive, first_seen, last_seen "
                             f"FROM {db.offers_of(user_id)} WHERE dup_of IS NULL "
                             f"AND dup_key IN ({','.join('?' * len(chunk))})", chunk):
            copies.setdefault(r["dup_key"], []).append(dict(r))
    return copies


def _variant_counts(con: sqlite3.Connection, offers: list[dict]) -> dict[str, int]:
    counts: dict[str, int] = {}
    for chunk in _chunks([o["uid"] for o in offers]):
        for r in con.execute(f"SELECT dup_of, COUNT(*) n FROM offers WHERE dup_of IN ({','.join('?' * len(chunk))}) "
                             f"GROUP BY dup_of", chunk):
            counts[r["dup_of"]] = r["n"]
    return counts


def is_other_board(copy: dict, offer: dict) -> bool:
    return copy["source"] != offer["source"]


def _also_on(offer: dict, copies: list[dict]) -> list[dict]:
    """The other boards listing the offer, each once."""
    seen, also = set(), []
    for d in copies:
        if is_other_board(d, offer) and d["source"] not in seen:
            seen.add(d["source"])
            also.append({"source": d["source"], "url": d["url"]})
    return also


def _attach_related(con, user_id: int, offers: list[dict]) -> None:
    """Where else the same offer is listed (other boards), whether it is a repost, how many variants were collapsed."""
    copies_by_key = _copies_by_key(con, user_id, offers)
    variants = _variant_counts(con, offers)
    for o in offers:
        copies = copies_by_key.get(o["dup_key"], [])
        o["also_on"] = _also_on(o, copies)
        o["repost"] = reposts.find(o, copies)
        o["variants"] = variants.get(o["uid"], 0)


def followup_count(user_id: int, days: int) -> int:
    """How many of `user_id`'s applied offers have waited longer than `days` days without a reply / reminder."""
    with db.connect() as con:
        return con.execute(f"SELECT COUNT(*) FROM {db.offers_of(user_id)} WHERE dup_of IS NULL AND status='applied' "
                           "AND COALESCE(followup_at, status_changed, first_seen) < ?", (_ago(days),)).fetchone()[0]


def stats(user_id: int) -> dict:
    """Counters of the panel as `user_id` sees the offers."""
    src = db.offers_of(user_id)
    with db.connect() as con:
        by_status = {r[0]: r[1] for r in con.execute(
            f"SELECT status, COUNT(*) FROM {src} WHERE dup_of IS NULL GROUP BY status")}
        by_source = {r[0]: r[1] for r in con.execute(
            f"SELECT source, COUNT(*) FROM {src} WHERE dup_of IS NULL AND status NOT IN ('rejected','hidden','expired') "
            "GROUP BY source")}
        starred = con.execute(f"SELECT COUNT(*) FROM {src} WHERE dup_of IS NULL AND starred=1").fetchone()[0]
        total = con.execute("SELECT COUNT(*) FROM offers WHERE dup_of IS NULL").fetchone()[0]
        dead = con.execute(f"SELECT COUNT(*) FROM {src} WHERE dup_of IS NULL AND alive='dead' "
                           "AND status NOT IN ('rejected','hidden','expired')").fetchone()[0]
        variants = con.execute("SELECT COUNT(*) FROM offers WHERE dup_of IS NOT NULL").fetchone()[0]
        remote = con.execute(
            f"SELECT COUNT(*) FROM {src} WHERE dup_of IS NULL AND {REMOTE_TAB} AND NOT {APPLIED_SQL}").fetchone()[0]
        by_voi: dict[str, int] = {}
        for (v,) in con.execute(
                f"SELECT voivodeship FROM {src} WHERE dup_of IS NULL AND status NOT IN ('rejected','hidden','expired')"):
            for x in unpack(v):
                by_voi[x] = by_voi.get(x, 0) + 1
    return {"by_status": by_status, "by_source": by_source, "starred": starred, "total": total,
            "dead": dead, "variants": variants, "by_voivodeship": by_voi, "remote": remote}
