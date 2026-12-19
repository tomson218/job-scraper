"""Rules for automatically tidying offers (Settings → Automatic rules) and blacklists.

Rules only act on offers you have not touched yet: status "new", not starred
and not previously changed by a rule. The first matching rule wins (blacklists are checked first).

A rule in config.json:
    {"id": "fav", "name": "…", "enabled": true,
     "when": {"remote": true, "voi": ["swietokrzyskie"], "my_voi": false, "max_years": 2,
              "contract_only": ["b2b"], "contract_any": [], "levels": [], "title_any": [], "company_any": [],
              "sources": [], "min_salary": 0, "group": ""},
     "action": {"status": "interesting"} | {"starred": 1}}

Location conditions (remote / voi / my_voi) are joined with OR – one is enough; the other conditions with AND.
max_years: when the offer states required years – they must be ≤ max_years; when it does not – the offer matches
unless it is a senior position (the offer then gets the "? experience" badge).
"""
from __future__ import annotations

from collections import Counter

from scraper.storage import db
from scraper.parsing import geo
from scraper.rules.rules_config import normalize_blacklist, normalize_groups, normalize_rules
from scraper.rules.rules_match import decide

BLACKLIST_RULES = {
    "bl_title": "Blacklist: job title",
    "bl_company": "Blacklist: company",
    "bl_phrase": "Excluding phrases in the text",
}


# ----------------------------------------------------------------- database
# Rules act on one account's own state (offer_state via db.offers_of); the caller always names the account.
_CANDIDATE_COLUMNS = ("uid, source, title, company, location, remote, abroad, voivodeship, contract, level, "
                      "req_years, tags, content_flags, salary_month_min, salary_month_max, alive_checked, "
                      "travel_km, rule_applied")


def _candidates_sql(user_id: int) -> str:
    return (f"SELECT {_CANDIDATE_COLUMNS} FROM {db.offers_of(user_id)} "
            "WHERE dup_of IS NULL AND status='new' AND starred=0 AND rule_applied IS NULL")


def _apply_sql() -> str:
    """Inserts/updates the account's state for one offer – only while it is still untouched (status new,
    not starred, no rule yet), so a click in the panel in the meantime is never overwritten."""
    return ("INSERT INTO offer_state(user_id, uid, status, starred, rule_applied, status_changed) "
            "SELECT ?, uid, ?, ?, ?, CASE WHEN ? != 'new' THEN ? ELSE NULL END FROM main.offers "
            "WHERE uid = ? AND NOT EXISTS (SELECT 1 FROM offer_state s WHERE s.user_id = ? AND s.uid = offers.uid "
            "AND (s.status != 'new' OR s.starred != 0 OR s.rule_applied IS NOT NULL)) "
            "ON CONFLICT(user_id, uid) DO UPDATE SET status = excluded.status, starred = excluded.starred, "
            "rule_applied = excluded.rule_applied, "
            "status_changed = COALESCE(excluded.status_changed, offer_state.status_changed)")


def _undo_sql() -> str:
    """Restores the logged state – only while the offer still carries exactly what the rule set."""
    return ("INSERT INTO offer_state(user_id, uid, status, starred, rule_applied) "
            "SELECT ?, uid, ?, ?, ? FROM main.offers WHERE uid = ? "
            "AND EXISTS (SELECT 1 FROM offer_state s WHERE s.user_id = ? AND s.uid = offers.uid "
            "AND s.status = ? AND s.starred = ? AND s.rule_applied IS ?) "
            "ON CONFLICT(user_id, uid) DO UPDATE SET status = excluded.status, starred = excluded.starred, "
            "rule_applied = excluded.rule_applied")


def _context(cfg: dict) -> dict:
    return {"my_voi": cfg.get("my_voivodeships") or [],
            "groups": {g["name"].lower(): g["patterns"] for g in normalize_groups(cfg.get("title_groups"))}}


def plan(cfg: dict, user_id: int) -> tuple[list[tuple[dict, str, dict]], list[dict]]:
    """What the rules from `cfg` would do (without saving): [(offer, rule id, action)], candidates."""
    rules = normalize_rules(cfg.get("rules"))
    bl = normalize_blacklist(cfg.get("blacklist"))
    ctx = _context(cfg)
    with db.connect() as con:
        cands = [dict(r) for r in con.execute(_candidates_sql(user_id))]
    out = []
    for o in cands:
        d = decide(o, rules, bl, ctx)
        if d:
            out.append((o, *d))
    return out, cands


def rule_names(cfg: dict) -> dict[str, str]:
    return {**BLACKLIST_RULES, **{r["id"]: r["name"] for r in normalize_rules(cfg.get("rules"))}}


def _by_rule(changes: list) -> dict[str, list]:
    by_rule: dict[str, list] = {}
    for o, rid, _a in changes:
        by_rule.setdefault(rid, []).append(o)
    return by_rule


def _rule_order(cfg: dict) -> list[str]:
    return [*BLACKLIST_RULES, *(r["id"] for r in normalize_rules(cfg.get("rules")))]


def _unchecked_uids(candidates: list[dict]) -> list[str]:
    """Offers whose page content has not been read yet (the content rules cannot judge them)."""
    return [o["uid"] for o in candidates if not o.get("alive_checked")][:2000]


def _sample(o: dict) -> dict:
    return {"uid": o["uid"], "title": o["title"], "company": o["company"] or ""}


def _rule_row(rid: str, names: dict, offers: list[dict], samples: int) -> dict:
    return {"id": rid, "name": names.get(rid, rid), "count": len(offers),
            "samples": [_sample(o) for o in offers[:samples]]}


def preview(cfg: dict, user_id: int, samples: int = 5) -> dict:
    changes, cands = plan(cfg, user_id)
    names = rule_names(cfg)
    by_rule = _by_rule(changes)
    return {
        "candidates": len(cands),
        "total": len(changes),
        "unchecked_uids": _unchecked_uids(cands),
        "rules": [_rule_row(rid, names, by_rule.get(rid, []), samples) for rid in _rule_order(cfg)],
    }


def _next_batch(con, user_id: int) -> int:
    return (con.execute("SELECT COALESCE(MAX(batch), 0) FROM rule_log WHERE user_id=?",
                        (user_id,)).fetchone()[0] or 0) + 1


def _apply_change(con, sql: str, user_id: int, batch: int, ts: str, change: tuple) -> None:
    """One rule's action on one offer; what really changed goes to the log (for undo)."""
    o, rid, action = change
    new_status = action.get("status", "new")
    new_starred = 1 if action.get("starred") else 0
    cur = con.execute(sql, (user_id, new_status, new_starred, rid, new_status, ts, o["uid"], user_id))
    if cur.rowcount:
        con.execute("INSERT INTO rule_log(user_id, batch, uid, rule, prev_status, prev_starred, prev_rule, "
                    "new_status, new_starred, ts) VALUES (?,?,?,?,?,?,?,?,?,?)",
                    (user_id, batch, o["uid"], rid, "new", 0, None, new_status, new_starred, ts))


def _batch_summary(con, user_id: int, batch: int) -> tuple[int, dict]:
    n = con.execute("SELECT COUNT(*) FROM rule_log WHERE user_id=? AND batch=?", (user_id, batch)).fetchone()[0]
    by_rule = dict(Counter(r[0] for r in con.execute(
        "SELECT rule FROM rule_log WHERE user_id=? AND batch=?", (user_id, batch))))
    return n, by_rule


def apply(cfg: dict, user_id: int) -> dict:
    """Applies the rules for one account and records what changed (for undo). Returns {batch, total, by_rule}."""
    changes, _ = plan(cfg, user_id)
    if not changes:
        return {"batch": None, "total": 0, "by_rule": {}}
    ts = db.now()
    sql = _apply_sql()
    with db._lock, db.connect() as con:
        batch = _next_batch(con, user_id)
        for change in changes:
            _apply_change(con, sql, user_id, batch, ts, change)
        n, by_rule = _batch_summary(con, user_id, batch)
        con.execute("DELETE FROM rule_log WHERE user_id=? AND batch <= ?", (user_id, batch - 20))  # keep the last 20
    return {"batch": batch if n else None, "total": n, "by_rule": by_rule}


def last_batch(user_id: int) -> dict | None:
    with db.connect() as con:
        r = con.execute("SELECT batch, MAX(ts) ts, COUNT(*) n FROM rule_log "
                        "WHERE user_id=? AND batch=(SELECT MAX(batch) FROM rule_log WHERE user_id=?)",
                        (user_id, user_id)).fetchone()
    return {"batch": r["batch"], "ts": r["ts"], "count": r["n"]} if r and r["batch"] else None


def undo_last(user_id: int) -> dict:
    """Undoes the account's last rule application (offers changed manually since then stay as they are)."""
    lb = last_batch(user_id)
    if not lb:
        return {"reverted": 0, "skipped": 0}
    reverted = 0
    sql = _undo_sql()
    with db._lock, db.connect() as con:
        rows = con.execute("SELECT * FROM rule_log WHERE user_id=? AND batch=?", (user_id, lb["batch"])).fetchall()
        for r in rows:
            cur = con.execute(sql, (user_id, r["prev_status"], r["prev_starred"] or 0, r["prev_rule"], r["uid"],
                                    user_id, r["new_status"], r["new_starred"] or 0, r["rule"]))
            reverted += cur.rowcount
        con.execute("DELETE FROM rule_log WHERE user_id=? AND batch=?", (user_id, lb["batch"]))
    return {"reverted": reverted, "skipped": len(rows) - reverted}


def is_listed(company: str, companies: list[str]) -> bool:
    return company.lower() in (c.lower() for c in companies)


def block_company(cfg: dict, company: str, user_id: int) -> tuple[dict, int]:
    """Adds the company to the blacklist and hides its offers you have not touched.
    Returns the new blacklist (to be saved by the caller) and the number of hidden offers; "undo" restores them."""
    blacklist = normalize_blacklist(cfg.get("blacklist"))
    if not is_listed(company, blacklist["companies"]):
        blacklist["companies"].append(company)
    only_this = {"titles": [], "companies": [company], "phrases": []}
    applied = apply({**cfg, "rules": [], "blacklist": only_this}, user_id)
    return blacklist, applied["total"]


def group_counts(cfg: dict, user_id: int) -> list[dict]:
    """Job groups with the number of the account's active offers (tabs above the list)."""
    out = []
    with db.connect() as con:
        for g in normalize_groups(cfg.get("title_groups")):
            where = " OR ".join("pnorm(title) LIKE ?" for _ in g["patterns"])
            n = con.execute(f"SELECT COUNT(*) FROM {db.offers_of(user_id)} WHERE dup_of IS NULL "
                            f"AND status NOT IN ('rejected','hidden') AND ({where})",
                            [f"% {geo.norm(p)}%" for p in g["patterns"]]).fetchone()[0]
            out.append({**g, "count": n})
    return out
