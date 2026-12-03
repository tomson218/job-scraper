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
from .models import unpack

ACTION_STATUSES = ("interesting", "rejected", "hidden")
BLACKLIST_RULES = {
    "bl_title": "Blacklist: job title",
    "bl_company": "Blacklist: company",
    "bl_phrase": "Excluding phrases in the text",
}
_LIST_KEYS = ("voi", "contract_only", "contract_any", "levels", "title_any", "company_any", "sources")


def _str_list(v) -> list[str]:
    return [str(x).strip() for x in (v or []) if str(x).strip()] if isinstance(v, list) else []


def _num(v) -> int | None:
    if v is None or v == "" or isinstance(v, bool):
        return None
    try:
        return max(0, int(float(v)))
    except (TypeError, ValueError):
        return None


def normalize_rules(rules) -> list[dict]:
    """Cleans rules from the API / config.json (drops unknown fields, fills in missing ones)."""
    out, ids = [], set()
    for i, r in enumerate(rules if isinstance(rules, list) else []):
        if not isinstance(r, dict):
            continue
        rid = str(r.get("id") or f"r{i + 1}")[:40]
        while rid in ids:
            rid += "_"
        ids.add(rid)
        w = r.get("when") if isinstance(r.get("when"), dict) else {}
        when: dict = {k: _str_list(w.get(k)) for k in _LIST_KEYS}
        when["voi"] = [v for v in when["voi"] if v in geo.VOIVODESHIPS]
        when["remote"] = bool(w.get("remote"))
        when["my_voi"] = bool(w.get("my_voi"))
        when["min_salary"] = _num(w.get("min_salary")) or 0
        when["max_years"] = _num(w.get("max_years"))   # None = no condition; 0 = no experience
        when["max_km"] = _num(w.get("max_km"))         # None = no condition; commute from home at most this many km
        when["group"] = str(w.get("group") or "")
        a = r.get("action") if isinstance(r.get("action"), dict) else {}
        action = {"status": a["status"]} if a.get("status") in ACTION_STATUSES else {"starred": 1}
        out.append({"id": rid, "name": str(r.get("name") or rid)[:120], "enabled": r.get("enabled", True) is not False,
                    "when": when, "action": action})
    return out


def normalize_blacklist(bl) -> dict:
    bl = bl if isinstance(bl, dict) else {}
    return {k: _str_list(bl.get(k)) for k in ("titles", "companies", "phrases")}


def normalize_groups(groups) -> list[dict]:
    """[{"name": "Magazyn", "patterns": ["magazyn", "warehouse"]}] – without empty or repeated names."""
    out, seen = [], set()
    for g in groups if isinstance(groups, list) else []:
        if not isinstance(g, dict):
            continue
        name = str(g.get("name") or "").strip()[:60]
        pats = _str_list(g.get("patterns")) or ([name] if name else [])
        if name and name.lower() not in seen:
            seen.add(name.lower())
            out.append({"name": name, "patterns": pats[:30]})
    return out


# ----------------------------------------------------------------- matching
def _has_any(text: str, needles: list[str]) -> str:
    return next((n for n in needles if db.text_has(text, n)), "")


def blacklist_hit(o: dict, bl: dict) -> tuple[str, str]:
    """(blacklist rule id, what matched) or ("", "")."""
    if hit := _has_any(o.get("title") or "", bl["titles"]):
        return "bl_title", hit
    if hit := _has_any(o.get("company") or "", bl["companies"]):
        return "bl_company", hit
    hit = next((p for p in bl["phrases"] if is_phrase_in_content(o, p) or is_phrase_in_listing(o, p)), "")
    return ("bl_phrase", hit) if hit else ("", "")


def is_phrase_in_content(o: dict, phrase: str) -> bool:
    """Phrase found in the offer content during the liveness check."""
    return geo.norm(phrase) in {geo.norm(f) for f in unpack_flags(o.get("content_flags"))}


def is_phrase_in_listing(o: dict, phrase: str) -> bool:
    """Phrase in the title or tags from the offer list."""
    return db.text_has(" | ".join([o.get("title") or "", o.get("tags") or ""]), phrase)


def unpack_flags(v) -> list[str]:
    return [x.strip() for x in (v or "").split(",") if x.strip()]


# ----------------------------------------------------------------- rule conditions
# Each condition is a separate predicate (o, w, ctx) -> bool. A condition the rule does not set always matches.
# New condition = new function appended to CONDITIONS (no changes to the others).

def _voivodeships(o: dict) -> set[str]:
    return set(unpack(o.get("voivodeship")))


def _contracts(o: dict) -> set[str]:
    return set(unpack(o.get("contract")))


def is_remote_from_poland(o: dict) -> bool:
    return bool(o.get("remote")) and not o.get("abroad")


def is_in_voivodeships(o: dict, voivodeships: list[str]) -> bool:
    return bool(_voivodeships(o) & set(voivodeships))


def is_within_km(o: dict, max_km: int) -> bool:
    return o.get("travel_km") is not None and float(o["travel_km"]) <= max_km


def has_distance_condition(w: dict) -> bool:
    return w.get("max_km") is not None


def has_location_condition(w: dict) -> bool:
    return w["remote"] or bool(w["voi"]) or w["my_voi"] or has_distance_condition(w)


def matches_location(o: dict, w: dict, ctx: dict) -> bool:
    """Location: one of the set conditions is enough (OR)."""
    if not has_location_condition(w):
        return True
    return ((w["remote"] and is_remote_from_poland(o))
            or is_in_voivodeships(o, w["voi"])
            or (w["my_voi"] and is_in_voivodeships(o, ctx["my_voi"]))
            or (has_distance_condition(w) and is_within_km(o, w["max_km"])))


def has_only_contracts(o: dict, allowed: list[str]) -> bool:
    contracts = _contracts(o)
    return bool(contracts) and contracts <= set(allowed)


def matches_contract_only(o: dict, w: dict, ctx: dict) -> bool:
    return not w["contract_only"] or has_only_contracts(o, w["contract_only"])


def matches_contract_any(o: dict, w: dict, ctx: dict) -> bool:
    return not w["contract_any"] or bool(_contracts(o) & set(w["contract_any"]))


def matches_levels(o: dict, w: dict, ctx: dict) -> bool:
    return not w["levels"] or (o.get("level") or "unknown") in w["levels"]


def is_years_known(o: dict) -> bool:
    return o.get("req_years") is not None


def is_senior(o: dict) -> bool:
    return (o.get("level") or "") == "senior"


def matches_years(o: dict, w: dict, ctx: dict) -> bool:
    """Known years – at most max_years; unknown – any position except senior."""
    if w["max_years"] is None:
        return True
    if is_years_known(o):
        return float(o["req_years"]) <= w["max_years"]
    return not is_senior(o)


def matches_title(o: dict, w: dict, ctx: dict) -> bool:
    return not w["title_any"] or bool(_has_any(o.get("title") or "", w["title_any"]))


def matches_company(o: dict, w: dict, ctx: dict) -> bool:
    return not w["company_any"] or bool(_has_any(o.get("company") or "", w["company_any"]))


def matches_source(o: dict, w: dict, ctx: dict) -> bool:
    return not w["sources"] or o.get("source") in w["sources"]


def _salary(o: dict) -> float:
    return o.get("salary_month_max") or o.get("salary_month_min") or 0


def matches_salary(o: dict, w: dict, ctx: dict) -> bool:
    return not w["min_salary"] or _salary(o) >= w["min_salary"]


def matches_group(o: dict, w: dict, ctx: dict) -> bool:
    if not w["group"]:
        return True
    patterns = ctx["groups"].get(w["group"].lower()) or []
    return bool(_has_any(o.get("title") or "", patterns))


CONDITIONS = (matches_location, matches_contract_only, matches_contract_any, matches_levels, matches_years,
              matches_title, matches_company, matches_source, matches_salary, matches_group)


def matches(o: dict, rule: dict, ctx: dict) -> bool:
    """Whether the offer meets all the rule's conditions."""
    return all(cond(o, rule["when"], ctx) for cond in CONDITIONS)


def decide(o: dict, rules: list[dict], bl: dict, ctx: dict) -> tuple[str, dict] | None:
    """First matching rule: (id, action) or None."""
    rid, _ = blacklist_hit(o, bl)
    if rid:
        return rid, {"status": "hidden"}
    for r in rules:
        if r["enabled"] and matches(o, r, ctx):
            return r["id"], r["action"]
    return None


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
