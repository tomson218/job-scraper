"""Database schema: tables, columns added by later versions, schema version."""
from __future__ import annotations

SCHEMA_VERSION = 17
SCHEMA = """
CREATE TABLE IF NOT EXISTS offers (
    uid TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    title TEXT NOT NULL,
    company TEXT,
    location TEXT,
    remote INTEGER DEFAULT 0,
    salary_min REAL, salary_max REAL,
    salary_currency TEXT, salary_period TEXT, salary_text TEXT,
    salary_month_min REAL, salary_month_max REAL,
    level TEXT,
    published_at TEXT,
    tags TEXT,
    keywords TEXT,
    url TEXT NOT NULL,
    dup_key TEXT,
    first_seen TEXT NOT NULL,
    last_seen TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',      -- new / interesting / applied / interview / rejected / hidden
    starred INTEGER NOT NULL DEFAULT 0,
    note TEXT DEFAULT '',
    status_changed TEXT
);
CREATE INDEX IF NOT EXISTS ix_offers_seen ON offers(first_seen);
CREATE INDEX IF NOT EXISTS ix_offers_dup ON offers(dup_key);
CREATE INDEX IF NOT EXISTS ix_offers_status ON offers(status);

CREATE TABLE IF NOT EXISTS runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    started TEXT, finished TEXT,
    stats TEXT          -- JSON: {source: {found, new, error}}
);

-- application timeline: filled by triggers (version 6) and by follow-up actions
CREATE TABLE IF NOT EXISTS offer_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uid TEXT NOT NULL,
    event TEXT NOT NULL,                     -- a status, or reminded / replied
    cv TEXT,                                 -- CV profile sent (only for "applied")
    at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_offer_events_uid ON offer_events(uid);

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);

-- co zmieniły reguły automatyczne (do „Cofnij ostatnie zastosowanie reguł”)
CREATE TABLE IF NOT EXISTS rule_log (
    batch INTEGER NOT NULL,
    uid TEXT NOT NULL,
    rule TEXT,
    prev_status TEXT, prev_starred INTEGER, prev_rule TEXT,
    new_status TEXT, new_starred INTEGER,
    ts TEXT
);
CREATE INDEX IF NOT EXISTS ix_rule_log_batch ON rule_log(batch);

-- dojazd: współrzędne miejsc (Nominatim) i trasy z domu (OSRM) – żeby nie pytać dwa razy o to samo
CREATE TABLE IF NOT EXISTS geocache (query TEXT PRIMARY KEY, lat REAL, lon REAL, found INTEGER, ts TEXT);
CREATE TABLE IF NOT EXISTS routecache (key TEXT PRIMARY KEY, km REAL, minutes REAL, ts TEXT);

-- panel accounts (version 8): e-mail is stored lower case, the password only as a salted hash;
-- role (version 13): 'admin' may change the shared offers (fetch, online check, edit), 'user' only their own state
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user'
);

-- refresh tokens handed out (version 8): rotated on every use, revoked on logout; only the token id (jti) is kept
CREATE TABLE IF NOT EXISTS refresh_tokens (
    jti TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    rotated INTEGER NOT NULL DEFAULT 0       -- 1 = revoked because a newer token replaced it (not by logout)
);

-- what each user did with an offer (version 9); no row = untouched: status 'new', not starred, no note.
-- The columns status ... travel_checked of `offers` are from before version 9 (kept, no longer used).
CREATE TABLE IF NOT EXISTS offer_state (
    user_id INTEGER NOT NULL,
    uid TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'new',
    starred INTEGER NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    status_changed TEXT,
    applied_cv TEXT,
    rule_applied TEXT,
    followup_at TEXT,
    interview_at TEXT,
    travel_km REAL, travel_min REAL, travel_place TEXT, travel_origin TEXT, travel_checked TEXT,
    starred_at TEXT,                         -- when the offer got its star (NULL = not starred / starred before v11)
    PRIMARY KEY (user_id, uid)
);

-- each user's personal settings (version 9; the copy of the old config.json for user 1 came with version 10):
-- CV profiles, rules, blacklists, requirements, notifications, home... (the panel reads them per account;
-- background jobs and the command-line scripts still use data/config.json, which mirrors user 1's row)
CREATE TABLE IF NOT EXISTS user_settings (
    user_id INTEGER PRIMARY KEY,
    settings TEXT NOT NULL,                  -- JSON
    updated_at TEXT NOT NULL
);

-- each user's own named lists of offers ("sections", version 12); deleting a section never changes the offers
CREATE TABLE IF NOT EXISTS offer_sections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS offer_section_items (
    section_id INTEGER NOT NULL,
    uid TEXT NOT NULL,
    added_at TEXT NOT NULL,
    PRIMARY KEY (section_id, uid)
);

-- the CV file of each CV profile, kept in the database (version 14; before that: files in data/users/<id>/cv/)
CREATE TABLE IF NOT EXISTS cv_files (
    user_id INTEGER NOT NULL,
    profile_id TEXT NOT NULL,
    name TEXT NOT NULL,
    data BLOB NOT NULL,
    size INTEGER NOT NULL,
    uploaded TEXT NOT NULL,
    PRIMARY KEY (user_id, profile_id)
);

-- each account's link to its own Google account (version 17): Gmail and Calendar used on the user's behalf
CREATE TABLE IF NOT EXISTS google_accounts (
    user_id INTEGER PRIMARY KEY,
    email TEXT NOT NULL DEFAULT '',
    refresh_token TEXT NOT NULL,
    access_token TEXT NOT NULL DEFAULT '',
    expires_at REAL NOT NULL DEFAULT 0,     -- Unix time when access_token stops working
    connected_at TEXT NOT NULL
);

-- interviews found in the user's Gmail (version 17), waiting until the user accepts or dismisses them
CREATE TABLE IF NOT EXISTS interview_suggestions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    message_id TEXT NOT NULL,
    uid TEXT NOT NULL,
    interview_at TEXT NOT NULL DEFAULT '',  -- YYYY-MM-DDTHH:MM, '' = the e-mail named no date
    subject TEXT NOT NULL DEFAULT '',
    sender TEXT NOT NULL DEFAULT '',
    snippet TEXT NOT NULL DEFAULT '',
    received_at TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT 'pending',  -- pending / accepted / dismissed
    UNIQUE (user_id, message_id, uid)
);
"""
# columns added in version 2 (ALTER TABLE for existing databases)
NEW_COLUMNS = {
    "contract": "TEXT DEFAULT ''",        # ',uop,b2b,'
    "voivodeship": "TEXT DEFAULT ''",     # ',malopolskie,slaskie,'
    "dup_of": "TEXT",                     # uid of the "parent" offer if this is a variant of the same offer (different city order)
    "alive": "TEXT",                      # ok / dead / unknown / NULL = not checked
    "alive_checked": "TEXT",
    "alive_note": "TEXT",
    "req_years": "REAL",                  # required years of experience (from the offer page)
    "page_skills": "TEXT",                # technologies found in the offer content
    "applied_cv": "TEXT",                 # id of the CV profile used to apply (the "Apply with CV" button)
    # version 3
    "work_mode": "TEXT DEFAULT ''",       # remote / hybrid / office / ''
    "abroad": "INTEGER DEFAULT 0",        # 1 = location abroad only (e.g. 'Zdalnie, Lisbon')
    "company_url": "TEXT DEFAULT ''",     # offer / application on the employer's site
    "content_flags": "TEXT DEFAULT ''",   # excluding phrases found in the offer content (during the liveness check)
    "rule_applied": "TEXT",               # id of the rule that changed the offer (NULL = untouched by rules)
    "followup_at": "TEXT",                # when a reminder (follow-up) was sent after applying
    "travel_km": "REAL",                  # car commute from home to the nearest workplace from the offer
    "travel_min": "REAL",
    "travel_place": "TEXT",               # destination of the computation (e.g. 'Wola, Warszawa')
    "travel_origin": "TEXT",              # home coordinates used for the computation (home changed = compute again)
    "travel_checked": "TEXT",
    # version 4
    "page_text": "TEXT",                  # visible text of the offer page, saved once the user applied (offers expire)
    "page_text_at": "TEXT",
    # version 5
    "english": "TEXT",                    # required English: a / b / c (A1-A2, B1-B2, C1-C2), '' = not stated,
                                          # NULL = the offer page has not been read yet
    # version 7
    "interview_at": "TEXT",               # interview date and time as the user typed it (local): YYYY-MM-DDTHH:MM
    # version 11
    "employment": "TEXT DEFAULT ''",      # working time ',full,part,' (scraper/parsing/employment.py), '' = not stated
    # version 13
    "edited_fields": "TEXT DEFAULT ''",   # columns an admin corrected ',title,salary_min,' – a new fetch keeps them
    # version 14
    "expired_at": "TEXT",                 # when the online check first found the offer gone (its end date);
                                          # cleared when the offer is online again
    # version 15
    # job category from the title, e.g. 'backend' – 'other' when none fits (scraper/parsing/categories.py)
    "category": "TEXT NOT NULL DEFAULT 'other'",
    "subcategory": "TEXT",                # e.g. 'backend.python', NULL = only the category is known
}
