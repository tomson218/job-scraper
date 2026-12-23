"""Database versions 9–14: data per account, CV files in the database, the built-in rules (older versions are in
db_migrations.py). User statuses, notes and stars are never lost."""
from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

from scraper.settings import config
from scraper.parsing import employment
from scraper.parsing.textutil import pack
from scraper.storage.db_migrations import NOW_SQL
from scraper.storage.db_time import now


#: per-user columns of offer_state; before version 9 they were columns of `offers`
STATE_COLUMNS = ("status", "starred", "note", "status_changed", "applied_cv", "rule_applied", "followup_at",
                 "interview_at", "travel_km", "travel_min", "travel_place", "travel_origin", "travel_checked")
#: the account that owns everything saved before version 9 (the first one registered)
LEGACY_OWNER_ID = 1
_INSERT_USER_EVENT_SQL = (
    "INSERT INTO offer_events(user_id, uid, event, cv, at) VALUES "
    f"(NEW.user_id, NEW.uid, NEW.status, CASE WHEN NEW.status='applied' THEN NEW.applied_cv END, {NOW_SQL})"
)


def _add_user_column(con: sqlite3.Connection, table: str) -> None:
    have = {r["name"] for r in con.execute(f"PRAGMA table_info({table})")}
    if "user_id" not in have:
        con.execute(f"ALTER TABLE {table} ADD COLUMN user_id INTEGER NOT NULL DEFAULT {LEGACY_OWNER_ID}")


def _migrate_v9(con: sqlite3.Connection) -> None:
    """Accounts get their own data: statuses, stars, notes, commute, history and rule log move to user 1.

    The old columns of `offers` are left as they were (a fallback copy); nothing reads them any more.
    """
    _add_user_column(con, "offer_events")
    _add_user_column(con, "rule_log")
    con.execute("CREATE INDEX IF NOT EXISTS ix_offer_events_user ON offer_events(user_id, uid)")
    con.execute("CREATE INDEX IF NOT EXISTS ix_rule_log_user ON rule_log(user_id, batch)")
    con.execute("CREATE INDEX IF NOT EXISTS ix_offer_state_uid ON offer_state(uid)")
    columns = ", ".join(STATE_COLUMNS)
    con.execute(
        f"INSERT OR IGNORE INTO offer_state(user_id, uid, {columns}) "
        f"SELECT {LEGACY_OWNER_ID}, uid, COALESCE(status, 'new'), COALESCE(starred, 0), COALESCE(note, ''), "
        "status_changed, applied_cv, rule_applied, followup_at, interview_at, "
        "travel_km, travel_min, travel_place, travel_origin, travel_checked FROM offers "
        "WHERE COALESCE(status, 'new') != 'new' OR starred = 1 OR COALESCE(note, '') != '' "
        "OR status_changed IS NOT NULL OR applied_cv IS NOT NULL OR rule_applied IS NOT NULL "
        "OR followup_at IS NOT NULL OR interview_at IS NOT NULL OR travel_checked IS NOT NULL")
    # history is now written when offer_state changes (the old trigger on offers is dropped)
    con.execute("DROP TRIGGER IF EXISTS tr_offer_status")
    con.execute(
        "CREATE TRIGGER IF NOT EXISTS tr_offer_state_insert AFTER INSERT ON offer_state "
        f"WHEN NEW.status != 'new' BEGIN {_INSERT_USER_EVENT_SQL}; END")
    con.execute(
        "CREATE TRIGGER IF NOT EXISTS tr_offer_state_update AFTER UPDATE OF status, applied_cv ON offer_state "
        "WHEN OLD.status IS NOT NEW.status OR (NEW.status='applied' AND OLD.applied_cv IS NOT NEW.applied_cv) "
        f"BEGIN {_INSERT_USER_EVENT_SQL}; END")


def _migrate_v10(con: sqlite3.Connection) -> None:
    """The current settings (data/config.json, merged with the defaults) become user 1's own settings row.

    INSERT OR IGNORE: an existing row is never overwritten. The file itself stays – it mirrors user 1's row for
    the background jobs and command-line scripts (see scraper/settings/settings_store.py).
    """
    con.execute("INSERT OR IGNORE INTO user_settings(user_id, settings, updated_at) VALUES(?,?,?)",
                (LEGACY_OWNER_ID, json.dumps(config.load(), ensure_ascii=False), now()))


#: offer columns the employment type is read from
_EMPLOYMENT_SOURCES = ("title", "tags", "salary_text", "page_text")


def _migrate_v11(con: sqlite3.Connection) -> None:
    """Employment type: read from the title, tags, salary and the saved offer text; the offer pages of the rest are
    read by the next "still online" check."""
    rows = con.execute("SELECT uid, title, tags, salary_text, page_text FROM offers").fetchall()
    found = [(packed, r["uid"]) for r in rows
             if (packed := pack(employment.detect(" | ".join(r[c] or "" for c in _EMPLOYMENT_SOURCES))))]
    con.executemany("UPDATE offers SET employment=? WHERE uid=?", found)
    _add_starred_at(con)


def _add_starred_at(con: sqlite3.Connection) -> None:
    """offer_state.starred_at, kept by a trigger on every write path (panel, bulk changes, rules).

    Stars given by rules get the time from rule_log; older manual stars have no known time and stay NULL.
    """
    have = {r["name"] for r in con.execute("PRAGMA table_info(offer_state)")}
    if "starred_at" not in have:
        con.execute("ALTER TABLE offer_state ADD COLUMN starred_at TEXT")
    con.execute(
        "UPDATE offer_state SET starred_at = (SELECT MAX(r.ts) FROM rule_log r WHERE r.user_id = offer_state.user_id "
        "AND r.uid = offer_state.uid AND r.new_starred = 1) WHERE starred = 1 AND starred_at IS NULL")
    con.execute(
        "CREATE TRIGGER IF NOT EXISTS tr_offer_state_star_insert AFTER INSERT ON offer_state WHEN NEW.starred = 1 "
        f"BEGIN UPDATE offer_state SET starred_at = {NOW_SQL} WHERE user_id = NEW.user_id AND uid = NEW.uid; END")
    con.execute(
        "CREATE TRIGGER IF NOT EXISTS tr_offer_state_star_update AFTER UPDATE OF starred ON offer_state "
        "WHEN OLD.starred IS NOT NEW.starred BEGIN UPDATE offer_state SET starred_at = "
        f"CASE WHEN NEW.starred = 1 THEN {NOW_SQL} END WHERE user_id = NEW.user_id AND uid = NEW.uid; END")


def _migrate_v12(con: sqlite3.Connection) -> None:
    """Named offer sections: the tables come from SCHEMA and start empty; one section name per user (any case)."""
    con.execute("CREATE UNIQUE INDEX IF NOT EXISTS ix_offer_sections_name ON offer_sections(user_id, name COLLATE NOCASE)")
    con.execute("CREATE INDEX IF NOT EXISTS ix_offer_section_items_uid ON offer_section_items(uid)")


def _migrate_v13(con: sqlite3.Connection) -> None:
    """Account roles: everybody becomes a plain user, except the first account (the owner of the install), the admin."""
    have = {r["name"] for r in con.execute("PRAGMA table_info(users)")}
    if "role" not in have:
        con.execute("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'")
    con.execute("UPDATE users SET role='admin' WHERE id=(SELECT MIN(id) FROM users)")


#: the rule that rejects remote offers only possible from abroad – added once to every account's rules (version 14)
ABROAD_REMOTE_RULE = {"id": "abroad_remote", "name": "Remote from abroad only → rejected", "enabled": True,
                      "when": {"abroad_remote": True}, "action": {"status": "rejected"}}
#: what the folders of CV files are renamed to once their files are in the database (kept as a backup)
CV_BACKUP_SUFFIX = "-backup-v14"


def _with_abroad_rule(settings: dict) -> bool:
    """Puts the abroad rule first in stored rules that do not have it; False when nothing changed."""
    rules = settings.get("rules")
    if not isinstance(rules, list) or any(isinstance(r, dict) and r.get("id") == "abroad_remote" for r in rules):
        return False
    settings["rules"] = [dict(ABROAD_REMOTE_RULE), *rules]
    return True


def _add_abroad_rule(con: sqlite3.Connection) -> None:
    """Accounts whose settings store their own rules get the new rule (the others read it from the defaults)."""
    for row in con.execute("SELECT user_id, settings FROM user_settings").fetchall():
        settings = json.loads(row["settings"])
        if _with_abroad_rule(settings):
            con.execute("UPDATE user_settings SET settings=? WHERE user_id=?",
                        (json.dumps(settings, ensure_ascii=False), row["user_id"]))


def _cv_folders() -> list[tuple[int, Path]]:
    """(account id, folder with one sub-folder per CV profile) – data/cv/ is user 1's, from before accounts."""
    folders = [(LEGACY_OWNER_ID, config.DATA_DIR / "cv")]
    users_dir = config.DATA_DIR / "users"
    if users_dir.is_dir():
        folders += [(int(d.name), d / "cv") for d in users_dir.iterdir() if d.name.isdigit()]
    return [(user_id, folder) for user_id, folder in folders if folder.is_dir()]


def _first_file(profile_dir: Path) -> Path | None:
    files = sorted(p for p in profile_dir.glob("*") if p.is_file())
    return files[0] if files else None


def _uploaded(path: Path) -> str:
    return datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat(timespec="seconds")


def _import_cv_folder(con: sqlite3.Connection, user_id: int, folder: Path) -> None:
    """Every profile's file into cv_files (a profile already in the table keeps its row)."""
    for profile_dir in (d for d in folder.iterdir() if d.is_dir()):
        path = _first_file(profile_dir)
        if path is not None:
            con.execute("INSERT OR IGNORE INTO cv_files(user_id, profile_id, name, data, size, uploaded) "
                        "VALUES (?,?,?,?,?,?)", (user_id, profile_dir.name, path.name, path.read_bytes(),
                                                 path.stat().st_size, _uploaded(path)))


def _backup_name(folder: Path) -> Path:
    target = folder.with_name(folder.name + CV_BACKUP_SUFFIX)
    n = 1
    while target.exists():
        n += 1
        target = folder.with_name(f"{folder.name}{CV_BACKUP_SUFFIX}-{n}")
    return target


def _import_cv_files(con: sqlite3.Connection) -> None:
    """CV files from the disk into the database; the folders are renamed, not deleted (a backup)."""
    for user_id, folder in _cv_folders():
        _import_cv_folder(con, user_id, folder)
        folder.rename(_backup_name(folder))


def _migrate_v14(con: sqlite3.Connection) -> None:
    """End date of gone offers, the "remote from abroad only" rule, CV files stored in the database."""
    con.execute("UPDATE offers SET expired_at = alive_checked WHERE alive = 'dead' AND expired_at IS NULL")
    _add_abroad_rule(con)
    _import_cv_files(con)
