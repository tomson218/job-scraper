"""Database version 16: a rejected offer is never starred – rejected, interesting and starred exclude each other.

"Interesting" and "rejected" are both statuses, so an offer is only ever one of them. The star is a separate flag;
two triggers on offer_state keep it apart from "rejected" on every write path (panel, bulk changes, rules, undo):

* rejecting an offer takes its star away;
* starring a rejected offer brings it back to "new" (the star wins over an older rejection).

When one write both rejects and stars an offer, the rejection wins. Offers already rejected and starred lose the star.
"""
from __future__ import annotations

import sqlite3

#: the status that takes the star away
REJECTED = "rejected"


def migrate_v16(con: sqlite3.Connection) -> None:
    con.execute("UPDATE offer_state SET starred = 0 WHERE status = ? AND starred = 1", (REJECTED,))
    con.execute(
        "CREATE TRIGGER IF NOT EXISTS tr_offer_state_reject_insert AFTER INSERT ON offer_state "
        f"WHEN NEW.status = '{REJECTED}' AND NEW.starred = 1 "
        "BEGIN UPDATE offer_state SET starred = 0 WHERE user_id = NEW.user_id AND uid = NEW.uid; END")
    con.execute(
        "CREATE TRIGGER IF NOT EXISTS tr_offer_state_reject_update AFTER UPDATE OF status, starred ON offer_state "
        f"WHEN NEW.status = '{REJECTED}' AND NEW.starred = 1 AND OLD.status IS NOT '{REJECTED}' "
        "BEGIN UPDATE offer_state SET starred = 0 WHERE user_id = NEW.user_id AND uid = NEW.uid; END")
    con.execute(
        "CREATE TRIGGER IF NOT EXISTS tr_offer_state_star_rejected AFTER UPDATE OF starred ON offer_state "
        f"WHEN NEW.starred = 1 AND OLD.starred = 0 AND OLD.status = '{REJECTED}' AND NEW.status = '{REJECTED}' "
        "BEGIN UPDATE offer_state SET status = 'new' WHERE user_id = NEW.user_id AND uid = NEW.uid; END")
