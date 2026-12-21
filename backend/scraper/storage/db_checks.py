"""What the background checks read and write: the online check (liveness, page text) and the commute."""
from __future__ import annotations

from scraper.parsing.textutil import pack
from scraper.storage import db, offer_cache
from scraper.storage.db_time import ago as _ago, now

#: offers whose page text is kept – so it can be read before an interview even after the offer expires
KEEP_TEXT_STATUSES = ("applied", "interview")
#: longest saved offer text (characters)
MAX_PAGE_TEXT = 60_000
#: someone applied to the offer – its page text is worth keeping
_KEEP_TEXT_SQL = ("EXISTS (SELECT 1 FROM offer_state s WHERE s.uid = offers.uid AND s.status IN "
                  f"({','.join(repr(s) for s in KEEP_TEXT_STATUSES)}))")
#: every account rejected or hid the offer (with no accounts yet, nobody has)
_DROPPED_BY_ALL_SQL = ("(SELECT COUNT(*) FROM offer_state s WHERE s.uid = offers.uid AND s.status IN ('rejected','hidden'))"
                       " >= MAX(1, (SELECT COUNT(*) FROM users))")
_STARRED_BY_ANYONE_SQL = "EXISTS (SELECT 1 FROM offer_state s WHERE s.uid = offers.uid AND s.starred = 1)"


def offers_to_check(hours: float, limit: int, uids: list[str] | None = None) -> list[dict]:
    """Offers due for a liveness check (shared by all accounts); offers someone applied to without saved text are
    always due (to save the text). `keep_text` = someone applied, so the page text should be saved."""
    cols = f"uid, source, url, title, {_KEEP_TEXT_SQL} AS keep_text, page_text_at"
    with db.connect() as con:
        if uids:
            ph = ",".join("?" * len(uids))
            rows = con.execute(f"SELECT {cols} FROM offers WHERE uid IN ({ph})", uids).fetchall()
        else:
            rows = con.execute(
                f"SELECT {cols} FROM offers WHERE dup_of IS NULL "
                f"AND NOT {_DROPPED_BY_ALL_SQL} AND COALESCE(alive,'') != 'dead' "
                "AND (alive_checked IS NULL OR alive_checked < ? OR (alive='unknown' AND alive_checked < ?) "
                f"     OR ({_KEEP_TEXT_SQL} AND page_text_at IS NULL)) "
                f"ORDER BY ({_KEEP_TEXT_SQL} AND page_text_at IS NULL) DESC, "
                f"alive_checked IS NOT NULL, alive_checked, {_STARRED_BY_ANYONE_SQL} DESC, first_seen DESC LIMIT ?",
                (_ago(hours / 24), _ago(hours / 24 / 4), limit)).fetchall()
        return [dict(r) for r in rows]


def offers_found_since(user_id: int, ts: str) -> list[dict]:
    """New offers of one fetch (first seen at or after ts), without duplicates and those `user_id` dropped."""
    with db.connect() as con:
        rows = con.execute(f"SELECT * FROM {db.offers_of(user_id)} WHERE dup_of IS NULL AND first_seen >= ? "
                           "AND status NOT IN ('rejected','hidden','expired') ORDER BY first_seen DESC", (ts,)).fetchall()
        return [dict(r) for r in rows]


def save_page_text(uid: str, text: str) -> bool:
    """Saves the offer page text once (the first successful read is kept – later the offer may be gone)."""
    clean = (text or "").strip()[:MAX_PAGE_TEXT]
    if not clean:
        return False
    with db.write_lock, db.connect() as con:
        cur = con.execute("UPDATE offers SET page_text=?, page_text_at=? WHERE uid=? AND page_text_at IS NULL",
                          (clean, now(), uid))
    saved = cur.rowcount > 0
    if saved:
        offer_cache.get().catalog_changed()
    return saved


def get_page_text(uid: str) -> dict | None:
    """{'text', 'saved_at'} or None when the offer has no saved text."""
    with db.connect() as con:
        r = con.execute("SELECT page_text, page_text_at FROM offers WHERE uid=? AND page_text_at IS NOT NULL",
                        (uid,)).fetchone()
        return {"text": r["page_text"], "saved_at": r["page_text_at"]} if r else None


def offers_for_travel(user_id: int, origin: str, limit: int, uids: list[str] | None = None) -> list[dict]:
    """Offers to compute `user_id`'s commute for: with a location, not abroad-only, not yet computed from this home."""
    with db.connect() as con:
        if uids:
            ph = ",".join("?" * len(uids))
            rows = con.execute(f"SELECT uid, location FROM offers WHERE uid IN ({ph})", uids).fetchall()
        else:
            rows = con.execute(
                f"SELECT uid, location FROM {db.offers_of(user_id)} WHERE dup_of IS NULL "
                "AND status NOT IN ('rejected','hidden','expired') "
                "AND COALESCE(location,'') != '' AND COALESCE(abroad,0)=0 AND COALESCE(travel_origin,'') != ? "
                "ORDER BY starred DESC, first_seen DESC LIMIT ?", (origin, limit)).fetchall()
        return [dict(r) for r in rows]


def save_travel(user_id: int, uid: str, origin: str, km: float | None, minutes: float | None, place: str) -> None:
    """`user_id`'s commute to the offer (it depends on their home)."""
    fields = ["travel_km", "travel_min", "travel_place", "travel_origin", "travel_checked"]
    with db.write_lock, db.connect() as con:
        con.execute(db.upsert_state_sql(fields), (user_id, km, minutes, place, origin, now(), uid))
    offer_cache.get().user_changed(user_id)


def dead_urls() -> list[str]:
    """URLs of the offers found expired (for the Redis cache of expired offers)."""
    with db.connect() as con:
        return [r["url"] for r in con.execute("SELECT url FROM offers WHERE alive='dead' AND url != ''")]


#: the end date: set when the offer is first found gone, kept while it stays gone, cleared when it is online again
_EXPIRED_AT_SQL = "CASE WHEN ? = 'dead' THEN COALESCE(expired_at, ?) WHEN ? = 'ok' THEN NULL ELSE expired_at END"


def save_alive(uid: str, state: str, note: str = "", req_years=None, page_skills: list[str] | None = None,
               content_flags: list[str] | None = None, company_url: str = "", english: str | None = None,
               employment: list[str] | None = None) -> None:
    """Liveness check result. content_flags / english = None -> content not read (the previous value stays).
    `employment` read from the page fills the employment type only when the listing did not state it."""
    with db.write_lock, db.connect() as con:
        checked = now()
        con.execute("UPDATE offers SET alive=?, alive_note=?, alive_checked=?, expired_at=" + _EXPIRED_AT_SQL + ", "
                    "req_years=COALESCE(?, req_years), page_skills=COALESCE(NULLIF(?, ''), page_skills), "
                    "content_flags=COALESCE(?, content_flags), english=COALESCE(?, english), "
                    "company_url=CASE WHEN COALESCE(company_url,'')='' THEN ? ELSE company_url END, "
                    "employment=CASE WHEN COALESCE(employment,'')='' THEN ? ELSE employment END WHERE uid=?",
                    (state, note, checked, state, checked, state, req_years, ", ".join(page_skills or []),
                     None if content_flags is None else ", ".join(content_flags), english,
                     company_url or "", pack(employment or []), uid))
    offer_cache.get().catalog_changed()
