"""Saving fetched offers: new ones, offers seen again (except an admin's corrections) and their variants."""
from __future__ import annotations

import sqlite3
from typing import Iterable

from scraper.parsing import geo, models
from scraper.parsing.detect import CONTRACT_ORDER
from scraper.parsing.models import Offer
from scraper.parsing.textutil import pack, unpack
from scraper.storage import db, offer_cache
from scraper.storage.db_migrations import merge_locations
from scraper.storage.db_time import ago as _ago, now

#: how many days after its last sighting a "parent" offer still picks up new variants
VARIANT_WINDOW_DAYS = 14


UPDATABLE = ("title", "company", "location", "remote", "salary_min", "salary_max", "salary_currency",
             "salary_period", "salary_text", "salary_month_min", "salary_month_max", "level",
             "published_at", "tags", "url", "dup_key", "contract", "voivodeship", "work_mode", "abroad",
             "company_url", "employment")


def _main_variant(con: sqlite3.Connection, row: dict, window: str):
    """The saved offer this one is another variant of (same board and dup_key, seen recently), or None."""
    if not row["dup_key"]:
        return None
    return con.execute(
        "SELECT uid, location, keywords FROM offers WHERE source=? AND dup_key=? AND dup_of IS NULL "
        "AND last_seen >= ? ORDER BY first_seen LIMIT 1", (row["source"], row["dup_key"], window)).fetchone()


def is_insertable(column: str) -> bool:
    return column in UPDATABLE or column in ("uid", "source", "keywords", "category", "subcategory")


def _insert(con: sqlite3.Connection, row: dict, ts: str, window: str) -> int:
    """Saves a never-seen offer: 1 when it is new, 0 when it is a variant of a saved one (absorbed by it)."""
    main = _main_variant(con, row, window)
    cols = [c for c in row if is_insertable(c)]
    con.execute(f"INSERT INTO offers ({','.join(cols)}, first_seen, last_seen, dup_of) VALUES "
                f"({','.join('?' * len(cols))}, ?, ?, ?)", (*[row[c] for c in cols], ts, ts, main["uid"] if main else None))
    if main:
        _absorb(con, main["uid"], row, ts)
        return 0
    return 1


def _merged_keywords(saved: str | None, found: Iterable[str]) -> str:
    return ", ".join(sorted({*filter(None, (saved or "").split(", ")), *found}))


def _refresh(con: sqlite3.Connection, o: Offer, row: dict, saved, ts: str) -> None:
    """An offer seen again: the board's values (except an admin's corrections), its phrases, last_seen."""
    sets = ", ".join(_board_update(c) for c in UPDATABLE)
    con.execute(f"UPDATE offers SET {sets}, {_CATEGORY_UPDATE}, keywords=?, last_seen=? WHERE uid=?",
                (*[row[c] for c in UPDATABLE], row["category"], row["subcategory"],
                 _merged_keywords(saved["keywords"], o.keywords), ts, row["uid"]))
    if saved["dup_of"]:
        _absorb(con, saved["dup_of"], row, ts)


def upsert(offers: Iterable[Offer]) -> int:
    """Saves offers. Returns the number of NEW offers. Does not overwrite statuses and notes.
    Further variants of the same offer (same board, title and company – e.g. another city)
    are saved as "dup_of" the main offer and their locations are appended to it."""
    new = 0
    ts = now()
    window = _ago(VARIANT_WINDOW_DAYS)
    with db.write_lock, db.connect() as con:
        for o in offers:
            row = o.to_row()
            saved = con.execute("SELECT keywords, dup_of FROM offers WHERE uid=?", (row["uid"],)).fetchone()
            if saved is None:
                new += _insert(con, row, ts, window)
            else:
                _refresh(con, o, row, saved, ts)
    offer_cache.get().offers_saved()
    return new


def _unless_edited(column: str, edited: str, new_value: str) -> str:
    """SET clause: `column` = `new_value`, unless an admin corrected the field `edited` (then the column stays)."""
    return f"{column}=CASE WHEN instr(COALESCE(edited_fields, ''), ',{edited},') > 0 THEN {column} ELSE {new_value} END"


def _board_update(column: str) -> str:
    """SET clause of a fetched value: an empty one keeps the saved value, and so does an admin's correction."""
    return _unless_edited(column, column, f"COALESCE(NULLIF(?, ''), {column})")


#: the category follows the fetched title – unless an admin corrected the title (then it follows the correction)
_CATEGORY_UPDATE = f"{_unless_edited('category', 'title', '?')}, {_unless_edited('subcategory', 'title', '?')}"


def _absorb(con, main_uid: str, row: dict, ts: str) -> None:
    m = con.execute("SELECT location, keywords, contract FROM offers WHERE uid=?", (main_uid,)).fetchone()
    if not m:
        return
    loc = merge_locations([m["location"], row["location"]])
    kws = sorted({*filter(None, (m["keywords"] or "").split(", ")), *filter(None, row["keywords"].split(", "))})
    contracts = sorted({*unpack(m["contract"]), *unpack(row["contract"])}, key=CONTRACT_ORDER.index)
    con.execute("UPDATE offers SET location=?, voivodeship=?, abroad=?, keywords=?, contract=?, last_seen=? WHERE uid=?",
                (loc, pack(geo.voivodeships(loc, models.EXTRA_CITIES)), int(geo.is_abroad(loc, models.EXTRA_CITIES)),
                 ", ".join(kws), pack(contracts), ts, main_uid))
