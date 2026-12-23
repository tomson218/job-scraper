"""Writing the shared offers on an admin's behalf (the corrections of scraper/offers/offer_edit.py)."""
from __future__ import annotations

from scraper.storage import db, offer_cache
from scraper.parsing import categories
from scraper.parsing.textutil import pack, unpack


def _category_columns(columns: dict, tags: str | None) -> dict:
    """A corrected title puts the offer in the category of the new title."""
    return categories.columns(columns["title"], tags) if "title" in columns else {}


def edit(uid: str, columns: dict) -> bool:
    """Writes `columns` of the offer and remembers them as corrected (a new fetch keeps them). False = no such offer."""
    if not columns:
        return False
    with db.connect() as con:
        row = con.execute("SELECT edited_fields, tags FROM offers WHERE uid=?", (uid,)).fetchone()
        if row is None:
            return False
        edited = pack(sorted({*unpack(row["edited_fields"]), *columns}))
        columns = {**columns, **_category_columns(columns, row["tags"])}
        sets = ", ".join(f"{c}=?" for c in columns)
        con.execute(f"UPDATE offers SET {sets}, edited_fields=? WHERE uid=?", (*columns.values(), edited, uid))
    offer_cache.get().offers_saved()
    return True
