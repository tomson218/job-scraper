"""Writing the shared offers on an admin's behalf (the corrections of scraper/offers/offer_edit.py)."""
from __future__ import annotations

from scraper.storage import db, offer_cache
from scraper.parsing.textutil import pack, unpack


def edit(uid: str, columns: dict) -> bool:
    """Writes `columns` of the offer and remembers them as corrected (a new fetch keeps them). False = no such offer."""
    if not columns:
        return False
    with db.connect() as con:
        row = con.execute("SELECT edited_fields FROM offers WHERE uid=?", (uid,)).fetchone()
        if row is None:
            return False
        edited = pack(sorted({*unpack(row["edited_fields"]), *columns}))
        sets = ", ".join(f"{c}=?" for c in columns)
        con.execute(f"UPDATE offers SET {sets}, edited_fields=? WHERE uid=?", (*columns.values(), edited, uid))
    offer_cache.get().catalog_changed()
    return True
