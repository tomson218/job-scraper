"""Automatic rules and blacklists: applying, preview, undo, the API and the categories."""
from __future__ import annotations

from conftest import USER

import pytest

from scraper.settings import settings_store
from scraper.storage import db, db_checks, db_state
from scraper.parsing import models
from scraper.rules import rules


def O(title, url, **kw):  # noqa: N802 – short offer constructor for tests
    return models.Offer(kw.pop("source", "pracuj"), title, f"https://p/{url}", **kw)


def save_cfg(**kw):
    cfg = settings_store.load(USER)
    cfg.update(kw)
    settings_store.save(USER, cfg)
    return cfg


def row(uid):
    return db.get_offer(USER, uid)

USER_RULES = [
    {"id": "b2b", "name": "Tylko B2B", "when": {"contract_only": ["b2b"]}, "action": {"status": "rejected"}},
    {"id": "fav", "name": "Blisko", "when": {"remote": True, "voi": ["swietokrzyskie", "malopolskie"], "max_years": 2},
     "action": {"starred": 1}},
    {"id": "mine", "name": "Moje regiony", "when": {"my_voi": True}, "action": {"status": "interesting"}},
]


@pytest.fixture
def ruled(seed):
    save_cfg(rules=USER_RULES, my_voivodeships=["swietokrzyskie", "malopolskie", "slaskie"],
             blacklist={"titles": ["magazynier", "praca na produkcji"], "companies": ["Zła Firma"],
                        "phrases": ["prawo jazdy kat. C"]})
    uids = seed(
        O("Python Dev", "b2b", location="Kielce", tags=["B2B"]),                       # 0 B2B only -> rejected
        O("Junior Analyst", "jr", location="Kraków", tags=["UoP"]),                     # 1 no years, junior -> star
        O("Senior Analyst", "sr", location="Kraków", tags=["UoP"]),                     # 2 senior without years -> interesting
        O("Data Analyst", "katowice", location="Katowice", tags=["UoP"]),               # 3 my regions -> interesting
        O("Analyst", "years", location="Zdalnie", remote=True, tags=["UoP"]),           # 4 remote, 4 years -> nothing
        O("Magazynier", "mag", location="Kielce"),                                      # 5 blacklist -> hidden
        O("Kierowca", "drv", location="Gdańsk", tags=["Prawo jazdy kat. C"]),           # 6 phrase -> hidden
        O("Księgowa", "firm", company="ZŁA FIRMA sp. z o.o.", location="Gdańsk"),       # 7 company -> hidden
        O("Analityk", "gdansk", location="Gdańsk"),                                     # 8 nothing matches
        O("Analityk", "abroad", location="Zdalnie, Lisbon", remote=True),               # 9 abroad -> nothing
    )
    with db.connect() as con:
        con.execute("UPDATE offers SET req_years=4 WHERE uid=?", (uids[4],))
    return uids


def test_rules_apply_in_order(ruled):
    res = rules.apply(settings_store.load(USER), USER)

    result = {
        "offers": [(row(u)["status"], row(u)["starred"], row(u)["rule_applied"]) for u in ruled],
        "total": res["total"],
    }
    expected = {
        "offers": [
            ("rejected", 0, "b2b"),
            ("new", 1, "fav"),
            ("interesting", 0, "mine"),
            ("interesting", 0, "mine"),
            ("new", 0, None),
            ("hidden", 0, "bl_title"),
            ("hidden", 0, "bl_phrase"),
            ("hidden", 0, "bl_company"),
            ("new", 0, None),
            ("new", 0, None),
        ],
        "total": 7,
    }
    assert result == expected


def test_rules_second_apply_changes_nothing_and_keeps_manual_unstar(ruled):
    """A second run changes nothing, and a star removed by hand does not come back."""
    rules.apply(settings_store.load(USER), USER)
    db_state.update_offer(USER, ruled[1], starred=0)

    second = rules.apply(settings_store.load(USER), USER)

    result = (second["total"], row(ruled[1])["starred"])
    expected = (0, 0)
    assert result == expected


def test_rules_never_touch_offers_changed_by_hand(ruled):
    db_state.update_offer(USER, ruled[0], status="applied")
    db_state.update_offer(USER, ruled[5], starred=1)

    rules.apply(settings_store.load(USER), USER)

    result = (row(ruled[0])["status"], row(ruled[5])["status"])
    expected = ("applied", "new")
    assert result == expected


def test_content_flags_from_page_trigger_blacklist(seed):
    save_cfg(rules=[], blacklist={"titles": [], "companies": [], "phrases": ["prawo jazdy kat. C"]})
    uid, = seed(O("Konsultant", 1, location="Kraków"))
    db_checks.save_alive(uid, "ok", content_flags=["prawo jazdy kat. C"])

    rules.apply(settings_store.load(USER), USER)

    result = row(uid)["status"]
    expected = "hidden"
    assert result == expected


def test_preview_counts_without_saving(ruled):
    p = rules.preview(settings_store.load(USER), USER)

    result = {
        "counts": {r["id"]: r["count"] for r in p["rules"]},
        "candidates": p["candidates"],
        "unchecked": len(p["unchecked_uids"]),
        "status_after_preview": row(ruled[0])["status"],  # preview saves nothing
    }
    expected = {
        "counts": {"bl_title": 1, "bl_company": 1, "bl_phrase": 1, "b2b": 1, "fav": 1, "mine": 2},
        "candidates": 10,
        "unchecked": 10,
        "status_after_preview": "new",
    }
    assert result == expected


def test_undo_reverts_rules_but_not_manual_changes(ruled):
    rules.apply(settings_store.load(USER), USER)
    db_state.update_offer(USER, ruled[2], status="applied")  # manual change after the rules – undo leaves it alone

    res = rules.undo_last(USER)

    result = {
        "undo": res,
        "first": (row(ruled[0])["status"], row(ruled[0])["rule_applied"]),
        "starred": row(ruled[1])["starred"],
        "manual": row(ruled[2])["status"],
        "last_batch": rules.last_batch(USER),
    }
    expected = {
        "undo": {"reverted": 6, "skipped": 1},
        "first": ("new", None),
        "starred": 0,
        "manual": "applied",
        "last_batch": None,
    }
    assert result == expected


def test_rules_api(client, ruled):
    unsaved = [{"id": "x", "name": "Wszystko z Gdańska", "when": {"voi": ["pomorskie"]}, "action": {"status": "hidden"}}]

    p = client.post("/api/rules/preview", json={"rules": unsaved}).get_json()
    applied = client.post("/api/rules/apply").get_json()
    last_rules = client.get("/api/meta").get_json()["last_rules"]["count"]
    undone = client.post("/api/rules/undo").get_json()["reverted"]

    result = {
        "preview_x": next(r for r in p["rules"] if r["id"] == "x")["count"],  # 8 (6 and 7 are caught by the blacklist)
        "applied_total": applied["total"],
        "has_batch": bool(applied["batch"]),
        "last_rules": last_rules,
        "reverted": undone,
    }
    expected = {"preview_x": 1, "applied_total": 7, "has_batch": True, "last_rules": 7, "reverted": 7}
    assert result == expected


def test_settings_roundtrip_for_rules(client):
    body = {"rules": [{"name": "Zła", "when": {"voi": ["nie-ma", "slaskie"], "max_years": "3"},
                       "action": {"status": "applied"}}],
            "blacklist": {"titles": [" magazynier ", ""]},
            "rules_auto": False, "followup_days": 0}

    cfg = client.put("/api/config", json=body).get_json()

    [r] = cfg["rules"]
    result = {
        "voi": r["when"]["voi"],
        "max_years": r["when"]["max_years"],
        "action": r["action"],
        "blacklist": cfg["blacklist"],
        "no_groups": "title_groups" not in cfg,
        "rules_auto": cfg["rules_auto"],
        "followup_days": cfg["followup_days"],
    }
    expected = {
        "voi": ["slaskie"],
        "max_years": 3,
        "action": {"starred": 1},
        "blacklist": {"titles": ["magazynier"], "companies": [], "phrases": []},
        "no_groups": True,
        "rules_auto": False,
        "followup_days": 1,
    }
    assert result == expected


def test_categories_in_meta_and_filter(client, seed):
    seed(O("Magazynier", 1), O("Warehouse worker", 2), O("Python Developer", 3))

    meta = {c["key"]: c for c in client.get("/api/meta").get_json()["categories"]}
    warehouse = meta["warehouse"]
    result = (
        (warehouse["name"], warehouse["count"], warehouse["subcategories"][0]["count"]),
        meta["backend"]["count"],
        client.get("/api/offers?categories=warehouse").get_json()["total"],
        client.get("/api/offers?categories=backend.python,warehouse.forklift").get_json()["total"],
        client.get("/api/offers?categories=nonsense").get_json()["total"],
    )
    expected = (("Warehouse & Logistics", 2, 2), 1, 2, 1, 3)  # an unknown key is no filter
    assert result == expected


def test_runner_applies_rules_after_scrape(monkeypatch, seed):
    from scraper.jobs import runner
    save_cfg(rules=USER_RULES, blacklist={"titles": [], "companies": [], "phrases": []},
             sources={k: {"enabled": False} for k in settings_store.load(USER)["sources"]})
    uid, = seed(O("Python Dev", 1, location="Kielce", tags=["B2B"]))
    r = runner.Runner()

    r.run(check_alive=False)

    result = (row(uid)["status"], r.state["rules"][USER]["total"])
    expected = ("rejected", 1)
    assert result == expected
