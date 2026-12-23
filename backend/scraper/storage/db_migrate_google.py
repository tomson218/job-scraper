"""Database version 17: Google integration – the link to each account's Google account and interview suggestions.

Both tables come from SCHEMA and start empty (nobody is connected yet); this only adds the index the panel reads by.
"""
from __future__ import annotations

import sqlite3


def migrate_v17(con: sqlite3.Connection) -> None:
    con.execute("CREATE INDEX IF NOT EXISTS ix_interview_suggestions_user ON interview_suggestions(user_id, state)")
