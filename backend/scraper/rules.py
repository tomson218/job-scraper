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

from . import db, geo
from .rules_config import normalize_blacklist, normalize_groups, normalize_rules
from .rules_match import decide

BLACKLIST_RULES = {
    "bl_title": "Blacklist: job title",
    "bl_company": "Blacklist: company",
    "bl_phrase": "Excluding phrases in the text",
}


# ----------------------------------------------------------------- database
_CANDIDATES = ("SELECT uid, source, title, company, location, remote, abroad, voivodeship, contract, level, req_years, "
               "tags, content_flags, salary_month_min, salary_month_max, alive_checked, travel_km FROM offers "
               "WHERE dup_of IS NULL AND status='new' AND starred=0 AND rule_applied IS NULL")


def _context(cfg: dict) -> dict:
    return {"my_voi": cfg.get("my_voivodeships") or [],
            "groups": {g["name"].lower(): g["patterns"] for g in normalize_groups(cfg.get("title_groups"))}}


def plan(cfg: dict) -> tuple[list[tuple[dict, str, dict]], list[dict]]:
    """What the rules from `cfg` would do (without saving): [(offer, rule id, action)], candidates."""
    rules = normalize_rules(cfg.get("rules"))
    bl = normalize_blacklist(cfg.get("blacklist"))
    ctx = _context(cfg)
    with db.connect() as con:
        cands = [dict(r) for r in con.execute(_CANDIDATES)]
    out = []
    for o in cands:
        d = decide(o, rules, bl, ctx)
        if d:
            out.append((o, *d))
    return out, cands


def rule_names(cfg: dict) -> dict[str, str]:
    return {**BLACKLIST_RULES, **{r["id"]: r["name"] for r in normalize_rules(cfg.get("rules"))}}


def preview(cfg: dict, samples: int = 5) -> dict:
    changes, cands = plan(cfg)
    names = rule_names(cfg)
    by_rule: dict[str, list] = {}
    for o, rid, _a in changes:
        by_rule.setdefault(rid, []).append(o)
    order = [*BLACKLIST_RULES, *(r["id"] for r in normalize_rules(cfg.get("rules")))]
    return {
        "candidates": len(cands),
        "total": len(changes),
        "unchecked_uids": [o["uid"] for o in cands if not o.get("alive_checked")][:2000],
        "rules": [{"id": rid, "name": names.get(rid, rid), "count": len(by_rule.get(rid, [])),
                   "samples": [{"uid": o["uid"], "title": o["title"], "company": o["company"] or ""}
                               for o in by_rule.get(rid, [])[:samples]]}
                  for rid in order],
    }


def apply(cfg: dict) -> dict:
    """Applies the rules and records what changed (for undo). Returns {batch, total, by_rule}."""
    changes, _ = plan(cfg)
    if not changes:
        return {"batch": None, "total": 0, "by_rule": {}}
    ts = db.now()
    with db._lock, db.connect() as con:
        batch = (con.execute("SELECT COALESCE(MAX(batch), 0) FROM rule_log").fetchone()[0] or 0) + 1
        for o, rid, action in changes:
            new_status = action.get("status", "new")
            new_starred = 1 if action.get("starred") else 0
            # WHERE condition: nothing changed since it was read (e.g. a click in the panel in the meantime)
            cur = con.execute(
                "UPDATE offers SET status=?, starred=?, rule_applied=?, "
                "status_changed=CASE WHEN ?!='new' THEN ? ELSE status_changed END "
                "WHERE uid=? AND status='new' AND starred=0 AND rule_applied IS NULL",
                (new_status, new_starred, rid, new_status, ts, o["uid"]))
            if cur.rowcount:
                con.execute("INSERT INTO rule_log(batch, uid, rule, prev_status, prev_starred, prev_rule, "
                            "new_status, new_starred, ts) VALUES (?,?,?,?,?,?,?,?,?)",
                            (batch, o["uid"], rid, "new", 0, None, new_status, new_starred, ts))
        n = con.execute("SELECT COUNT(*) FROM rule_log WHERE batch=?", (batch,)).fetchone()[0]
        by_rule = dict(Counter(r[0] for r in con.execute("SELECT rule FROM rule_log WHERE batch=?", (batch,))))
        con.execute("DELETE FROM rule_log WHERE batch <= ?", (batch - 20,))   # keep the last 20
    return {"batch": batch if n else None, "total": n, "by_rule": by_rule}


def last_batch() -> dict | None:
    with db.connect() as con:
        r = con.execute("SELECT batch, MAX(ts) ts, COUNT(*) n FROM rule_log "
                        "WHERE batch=(SELECT MAX(batch) FROM rule_log)").fetchone()
    return {"batch": r["batch"], "ts": r["ts"], "count": r["n"]} if r and r["batch"] else None


def undo_last() -> dict:
    """Undoes the last rule application – only offers you have not changed manually since then."""
    lb = last_batch()
    if not lb:
        return {"reverted": 0, "skipped": 0}
    reverted = 0
    with db._lock, db.connect() as con:
        rows = con.execute("SELECT * FROM rule_log WHERE batch=?", (lb["batch"],)).fetchall()
        for r in rows:
            cur = con.execute("UPDATE offers SET status=?, starred=?, rule_applied=? "
                              "WHERE uid=? AND status=? AND starred=? AND rule_applied=?",
                              (r["prev_status"], r["prev_starred"], r["prev_rule"], r["uid"],
                               r["new_status"], r["new_starred"], r["rule"]))
            reverted += cur.rowcount
        con.execute("DELETE FROM rule_log WHERE batch=?", (lb["batch"],))
    return {"reverted": reverted, "skipped": len(rows) - reverted}


def is_listed(company: str, companies: list[str]) -> bool:
    return company.lower() in (c.lower() for c in companies)


def block_company(cfg: dict, company: str) -> tuple[dict, int]:
    """Adds the company to the blacklist and hides its offers you have not touched.

    Returns the new blacklist (to be saved by the caller) and the number of hidden offers; "undo" restores them.
    """
    blacklist = normalize_blacklist(cfg.get("blacklist"))
    if not is_listed(company, blacklist["companies"]):
        blacklist["companies"].append(company)
    only_this = {"titles": [], "companies": [company], "phrases": []}
    applied = apply({**cfg, "rules": [], "blacklist": only_this})
    return blacklist, applied["total"]


def group_counts(cfg: dict) -> list[dict]:
    """Job groups with the number of active offers (tabs above the list)."""
    out = []
    with db.connect() as con:
        for g in normalize_groups(cfg.get("title_groups")):
            where = " OR ".join("pnorm(title) LIKE ?" for _ in g["patterns"])
            n = con.execute(f"SELECT COUNT(*) FROM offers WHERE dup_of IS NULL AND status NOT IN ('rejected','hidden') "
                            f"AND ({where})", [f"% {geo.norm(p)}%" for p in g["patterns"]]).fetchone()[0]
            out.append({**g, "count": n})
    return out
