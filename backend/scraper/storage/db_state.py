"""One account's changes to offers: status, star, note, follow-up – one offer or many at once."""
from __future__ import annotations

import sqlite3

from scraper.storage import db, offer_cache
from scraper.storage.db_time import now

#: what a user can change on an offer – their own state, plus the shared employer link
USER_FIELDS = ("status", "starred", "note", "applied_cv", "followup_at", "interview_at")
SHARED_FIELDS = ("company_url",)


def offer_exists(con: sqlite3.Connection, uid: str) -> bool:
    return con.execute("SELECT 1 FROM main.offers WHERE uid=?", (uid,)).fetchone() is not None


def _own_fields(fields: dict) -> dict:
    """The user's own fields; a new status also restarts the follow-up counter."""
    own = {k: v for k, v in fields.items() if k in USER_FIELDS}
    if "status" in own:
        own["status_changed"] = now()
        own.setdefault("followup_at", None)
    return own


def _shared_fields(fields: dict) -> dict:
    return {k: v for k, v in fields.items() if k in SHARED_FIELDS}


def _write_offer(con: sqlite3.Connection, user_id: int, uid: str, own: dict, shared: dict) -> None:
    if own:
        con.execute(db.upsert_state_sql(list(own)), (user_id, *own.values(), uid))
    if shared:
        con.execute(f"UPDATE offers SET {', '.join(f'{k}=?' for k in shared)} WHERE uid=?", (*shared.values(), uid))


def update_offer(user_id: int, uid: str, **fields) -> bool:
    """Changes `user_id`'s status / star / note / ... of one offer (company_url is shared by everyone)."""
    own = _own_fields(fields)
    shared = _shared_fields(fields)
    if not (own or shared):
        return False
    with db.write_lock, db.connect() as con:
        if not offer_exists(con, uid):
            return False
        _write_offer(con, user_id, uid, own, shared)
    if shared:
        offer_cache.get().catalog_changed()
    return True


def _bulk_fields(fields: dict) -> dict:
    return {k: v for k, v in fields.items() if k in ("status", "starred")}


def _with_status_time(fields: dict) -> dict:
    return {**fields, "status_changed": now()} if "status" in fields else fields


def update_many(user_id: int, uids: list[str], **fields) -> int:
    """Status / star of many offers at once (for `user_id`). Returns the number of changed offers."""
    allowed = _bulk_fields(fields)
    if not allowed or not uids:
        return 0
    allowed = _with_status_time(allowed)
    sql = db.upsert_state_sql(list(allowed))
    with db.write_lock, db.connect() as con:
        return sum(con.execute(sql, (user_id, *allowed.values(), uid)).rowcount for uid in uids)


#: longest note added to many offers at once (characters)
MAX_NOTE_APPEND = 500


def is_empty_line(line: str) -> bool:
    return line == ""


def is_empty_selection(uids: list[str]) -> bool:
    return len(uids) == 0


def append_note(user_id: int, uids: list[str], text: str) -> int:
    """Adds `text` as a new line at the end of every offer's note – nothing already written is lost.

    Offers whose note already contains the text (case-insensitive) are skipped, so clicking twice does not
    repeat it. Returns the number of changed offers.
    """
    line = (text or "").strip()[:MAX_NOTE_APPEND]
    if is_empty_line(line) or is_empty_selection(uids):
        return 0
    sql = db.upsert_state_sql(["note"], where=" WHERE INSTR(LOWER(offer_state.note), LOWER(excluded.note))=0")
    sql = sql.replace("note=excluded.note", "note=CASE WHEN TRIM(offer_state.note)='' THEN excluded.note "
                                            "ELSE RTRIM(offer_state.note) || char(10) || excluded.note END")
    n = 0
    with db.write_lock, db.connect() as con:
        for uid in uids:
            n += con.execute(sql, (user_id, line, uid)).rowcount
    return n
