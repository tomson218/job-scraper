"""Voivodeships / remote, automatic rules, blacklists, job groups, follow-up, employer link."""
from __future__ import annotations

from conftest import USER

import json

import pytest

from scraper.parsing import detect
from scraper.settings import settings_store
from scraper.settings import config
from scraper.storage import db
from scraper.parsing import geo, models
from scraper.rules import rules
from scraper.jobs.alive import find_employer_url


def O(title, url, **kw):  # noqa: N802 – short offer constructor for tests
    return models.Offer(kw.pop("source", "pracuj"), title, f"https://p/{url}", **kw)


def save_cfg(**kw):
    cfg = settings_store.load(USER)
    cfg.update(kw)
    settings_store.save(USER, cfg)
    return cfg


def row(uid):
    return db.get_offer(USER, uid)


# ------------------------------------------------------------------ location
@pytest.mark.parametrize("loc,expected", [
    ("Zdalnie, Lisbon", True), ("Stockholm Metropolitan Area", True), ("Bengaluru", True),
    ("Zdalnie", False), ("Zdalnie, Poland", False), ("Kraków", False), ("Zdalnie, Nagłowice", False), ("", False),
])
def test_is_abroad(loc, expected):
    result = geo.is_abroad(loc)

    assert result is expected


def test_work_mode_detection():
    result = (
        detect.work_mode_from("praca hybrydowa (2 dni w tyg. stacjonarnie)", False),
        detect.work_mode_from("praca stacjonarna", False),
        detect.work_mode_from("praca zdalna praca hybrydowa", True),
        O("Analityk (praca hybrydowa)", 1, location="Kraków").finalize().work_mode,
    )
    expected = ("hybrid", "office", "remote", "hybrid")
    assert result == expected


def test_voivodeship_with_remote_skips_offers_abroad(seed):
    kielce, pl_remote, lisbon, krakow = seed(
        O("A", 1, location="Kielce"), O("B", 2, location="Zdalnie", remote=True),
        O("C", 3, location="Zdalnie, Lisbon", remote=True), O("D", 4, location="Kraków"))

    only, _ = db.query_offers(USER, voivodeships=["swietokrzyskie"])
    with_remote, _ = db.query_offers(USER, voivodeships=["swietokrzyskie"], with_remote=True)
    tab, _ = db.query_offers(USER, status="remote")

    result = {
        "voivodeship_only": [o["uid"] for o in only],
        "with_remote": {o["uid"] for o in with_remote},
        "remote_tab": [o["uid"] for o in tab],
        "remote_count": db.stats(USER)["remote"],
    }
    expected = {
        "voivodeship_only": [kielce],
        "with_remote": {kielce, pl_remote},
        "remote_tab": [pl_remote],
        "remote_count": 1,
    }
    assert result == expected


def test_hybrid_exp_and_group_filters(seed):
    hyb, rem, known = seed(O("Magazynier hybrydowo", 1, location="Kraków, hybrydowo"),
                           O("Tester", 2, location="Zdalnie", remote=True),
                           O("Analityk", 3, location="Kielce"))
    with db.connect() as con:
        con.execute("UPDATE offers SET req_years=2 WHERE uid=?", (known,))

    result = {
        "hybrid": [o["uid"] for o in db.query_offers(USER, hybrid=True)[0]],
        "hybrid_or_remote": {o["uid"] for o in db.query_offers(USER, hybrid=True, remote=True)[0]},
        "exp_2": [o["uid"] for o in db.query_offers(USER, exp="2")[0]],
        "exp_unknown": {o["uid"] for o in db.query_offers(USER, exp="unknown")[0]},
        "group": [o["uid"] for o in db.query_offers(USER, group=["magazyn"])[0]],  # "magazyn" matches "Magazynier"
        "empty_group_total": db.query_offers(USER, group=[])[1],
    }
    expected = {
        "hybrid": [hyb],
        "hybrid_or_remote": {hyb, rem},
        "exp_2": [known],
        "exp_unknown": {hyb, rem},
        "group": [hyb],
        "empty_group_total": 0,
    }
    assert result == expected


def test_migration_v3_fills_work_mode_and_abroad(seed):
    uid, = seed(O("X", 1, location="Zdalnie, Dublin", remote=True))
    with db.connect() as con:
        con.execute("UPDATE offers SET work_mode='', abroad=0")
        con.execute("UPDATE meta SET value='2' WHERE key='schema_version'")

    db.init()

    result = (row(uid)["work_mode"], row(uid)["abroad"])
    expected = ("remote", 1)
    assert result == expected


# ------------------------------------------------------------------ rules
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
    db.update_offer(USER, ruled[1], starred=0)

    second = rules.apply(settings_store.load(USER), USER)

    result = (second["total"], row(ruled[1])["starred"])
    expected = (0, 0)
    assert result == expected


def test_rules_never_touch_offers_changed_by_hand(ruled):
    db.update_offer(USER, ruled[0], status="applied")
    db.update_offer(USER, ruled[5], starred=1)

    rules.apply(settings_store.load(USER), USER)

    result = (row(ruled[0])["status"], row(ruled[5])["status"])
    expected = ("applied", "new")
    assert result == expected


def test_content_flags_from_page_trigger_blacklist(seed):
    save_cfg(rules=[], blacklist={"titles": [], "companies": [], "phrases": ["prawo jazdy kat. C"]})
    uid, = seed(O("Konsultant", 1, location="Kraków"))
    db.save_alive(uid, "ok", content_flags=["prawo jazdy kat. C"])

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
    db.update_offer(USER, ruled[2], status="applied")  # manual change after the rules – undo leaves it alone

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
            "title_groups": [{"name": "Magazyn", "patterns": ["magazyn"]}, {"name": "magazyn"}, {"name": ""}],
            "rules_auto": False, "followup_days": 0}

    cfg = client.put("/api/config", json=body).get_json()

    [r] = cfg["rules"]
    result = {
        "voi": r["when"]["voi"],
        "max_years": r["when"]["max_years"],
        "action": r["action"],
        "blacklist": cfg["blacklist"],
        "groups": [g["name"] for g in cfg["title_groups"]],
        "rules_auto": cfg["rules_auto"],
        "followup_days": cfg["followup_days"],
    }
    expected = {
        "voi": ["slaskie"],
        "max_years": 3,
        "action": {"starred": 1},
        "blacklist": {"titles": ["magazynier"], "companies": [], "phrases": []},
        "groups": ["Magazyn"],
        "rules_auto": False,
        "followup_days": 1,
    }
    assert result == expected


def test_groups_in_meta_and_filter(client, seed):
    save_cfg(title_groups=[{"name": "Magazyn", "patterns": ["magazyn", "warehouse"]}])
    seed(O("Magazynier", 1), O("Warehouse worker", 2), O("Tester", 3))

    result = (
        client.get("/api/meta").get_json()["title_groups"],
        client.get("/api/offers?group=magazyn").get_json()["total"],
        client.get("/api/offers?group=nieznana").get_json()["total"],
    )
    expected = ([{"name": "Magazyn", "patterns": ["magazyn", "warehouse"], "count": 2}], 2, 0)
    assert result == expected


# ------------------------------------------------------------------ follow-up, interview, employer link
@pytest.fixture
def overdue(seed):
    """An offer applied for long ago, waiting for a follow-up."""
    uid, = seed(O("Analityk", 1))
    db.update_offer(USER, uid, status="applied")
    with db.connect() as con:
        con.execute("UPDATE offer_state SET status_changed='2026-01-01T00:00:00+00:00' WHERE user_id=? AND uid=?",
                    (USER, uid))
    return uid


def test_followup_is_due_for_old_application(client, overdue):
    page = client.get("/api/offers?status=applied").get_json()

    result = (
        page["offers"][0]["followup_due"] >= 14,
        client.get("/api/offers?status=applied&followup=1").get_json()["total"],
        client.get("/api/meta").get_json()["stats"]["followup"],
    )
    expected = (True, 1, 1)
    assert result == expected


def test_followup_reminded_resets_counter(client, overdue):
    ok = client.post(f"/api/offers/{overdue}/followup", json={"action": "reminded"}).get_json()["ok"]

    o = client.get("/api/offers?status=applied").get_json()["offers"][0]
    result = (
        ok,
        o["followup_due"],
        "reminder sent" in o["note"],
        client.get("/api/offers?status=applied&followup=1").get_json()["total"],
    )
    expected = (True, None, True, 0)
    assert result == expected


def test_followup_interview_then_declined(client, overdue):
    client.post(f"/api/offers/{overdue}/followup", json={"action": "interview"})
    after_interview = row(overdue)["status"]

    client.post(f"/api/offers/{overdue}/followup", json={"action": "declined"})

    result = (after_interview, row(overdue)["status"], "declined" in row(overdue)["note"])
    expected = ("interview", "rejected", True)
    assert result == expected


def test_followup_validation(client, overdue):
    result = (
        client.post(f"/api/offers/{overdue}/followup", json={"action": "x"}).status_code,
        client.post("/api/offers/nope/followup", json={"action": "reminded"}).status_code,
    )
    expected = (400, 404)
    assert result == expected


def test_company_url_patch_and_alive(client, seed):
    uid, = seed(O("Analityk", 1))

    unsafe = client.patch(f"/api/offers/{uid}", json={"company_url": "javascript:alert(1)"}).status_code
    db.save_alive(uid, "ok", company_url="https://kariera.firma.pl/1")
    from_alive = row(uid)["company_url"]
    manual_ok = client.patch(f"/api/offers/{uid}", json={"company_url": "https://firma.pl/x"}).get_json()["ok"]
    db.save_alive(uid, "ok", company_url="https://inny.pl/2")  # a link entered by hand is not overwritten

    result = (unsafe, from_alive, manual_ok, row(uid)["company_url"])
    expected = (400, "https://kariera.firma.pl/1", True, "https://firma.pl/x")
    assert result == expected


@pytest.mark.parametrize("html, page, expected", [
    ('<a href="https://www.pracuj.pl/inne">Aplikuj na stronie pracodawcy</a>'
     '<a href="https://facebook.com/firma">Aplikuj na stronie firmy</a>'
     '<a href="https://kariera.firma.pl/oferta/1">Aplikuj na stronie pracodawcy</a>',
     "https://www.pracuj.pl/praca/x,oferta,1", "https://kariera.firma.pl/oferta/1"),
    (json.dumps({"applyUrl": "https://jobs.acme.com/apply/9"}), "https://justjoin.it/x",
     "https://jobs.acme.com/apply/9"),
    ('<a href="https://firma.pl">O firmie</a>', "https://www.pracuj.pl/praca/x,oferta,1", ""),
])
def test_find_employer_url(html, page, expected):
    result = find_employer_url(html, page)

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
