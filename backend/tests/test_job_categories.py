"""Job categories of the offers: saved with each offer, the Redis index, the rule condition, admin corrections and
migration v15 (job title groups -> categories)."""
from __future__ import annotations

import json

import fakeredis
import pytest

from conftest import USER

from scraper.parsing.models import Offer
from scraper.rules import rules
from scraper.rules.rules_config import normalize_rules
from scraper.storage import category_index, db, db_migrate_categories, offer_cache


def offer(title: str, n: int, tags: list[str] | None = None) -> Offer:
    return Offer(source="olx", title=title, company=f"Firm {n}", url=f"https://example.com/{n}", tags=tags or [])


def category_of(uid: str) -> tuple:
    row = db.get_offer(USER, uid)
    return row["category"], row["subcategory"]


# ----------------------------------------------------------------- saved with the offer

def test_a_fetched_offer_is_saved_with_its_category(seed):
    uid, = seed(offer("Backend Developer", 1, tags=["Python", "Django"]))

    result = category_of(uid)

    expected = ("backend", "backend.python")
    assert result == expected


def test_an_admin_corrected_title_moves_the_offer_and_a_new_fetch_keeps_it(client, seed):
    uid, = seed(offer("Magazynier", 1))
    client.patch(f"/api/admin/offers/{uid}", json={"title": "Python Developer"})

    seed(offer("Magazynier", 1))

    result = category_of(uid)
    expected = ("backend", "backend.python")
    assert result == expected


# ----------------------------------------------------------------- Redis index

@pytest.fixture
def redis_on(monkeypatch):
    """The category index and the read cache on one fakeredis (the categories version lives in the read cache)."""
    client = fakeredis.FakeRedis()
    monkeypatch.setattr(offer_cache, "_instance", offer_cache.ReadCache(client))
    monkeypatch.setattr(category_index, "_instance", category_index.CategoryIndex(client))
    return client


def test_the_index_lists_the_offers_of_a_category_and_a_subcategory(seed, redis_on):
    python, java, driver = seed(offer("Python Developer", 1), offer("Java Developer", 2), offer("Kierowca", 3))

    index = category_index.get()
    result = (sorted(index.uids(["backend"])), sorted(index.uids(["backend.java", "warehouse"])))

    expected = (sorted([python, java]), sorted([java, driver]))
    assert result == expected


def test_the_index_is_built_again_after_the_offers_change(seed, redis_on):
    seed(offer("Python Developer", 1))
    category_index.get().uids(["backend"])

    second, = seed(offer("Django Developer", 2))  # a fetch bumps the categories version

    result = second in category_index.get().uids(["backend.python"])
    expected = True
    assert result == expected


def test_the_online_check_keeps_the_index(seed, redis_on):
    seed(offer("Python Developer", 1))
    builds = []
    index = category_index.CategoryIndex(redis_on, load_rows=lambda: builds.append(1) or [])
    index.uids(["backend"])

    offer_cache.get().catalog_changed()  # what the online check and the users' own changes do
    index.uids(["backend"])

    result = len(builds)
    expected = 1
    assert result == expected


def test_without_redis_there_is_no_index(seed):
    seed(offer("Python Developer", 1))

    result = category_index.get().uids(["backend"])

    expected = None
    assert result == expected


def test_the_list_filter_gives_the_same_offers_with_and_without_the_index(client, seed, monkeypatch):
    seed(offer("Python Developer", 1), offer("Java Developer", 2), offer("Kierowca", 3))
    url = "/api/offers?status=all&categories=backend.python,warehouse"
    without = sorted(o["title"] for o in client.get(url).get_json()["offers"])

    client_redis = fakeredis.FakeRedis()
    monkeypatch.setattr(offer_cache, "_instance", offer_cache.ReadCache(client_redis))
    monkeypatch.setattr(category_index, "_instance", category_index.CategoryIndex(client_redis))
    with_index = sorted(o["title"] for o in client.get(url).get_json()["offers"])

    result = (without, with_index)
    expected = (["Kierowca", "Python Developer"], ["Kierowca", "Python Developer"])
    assert result == expected


def test_a_broken_redis_falls_back_to_the_columns(seed, monkeypatch):
    class Broken:
        def get(self, *_):
            raise ConnectionError("down")

    monkeypatch.setattr(category_index, "_instance", category_index.CategoryIndex(Broken()))

    result = category_index.get().uids(["backend"])

    expected = None
    assert result == expected


# ----------------------------------------------------------------- rules

def test_a_rule_with_categories_takes_only_offers_in_them(seed):
    python, _java, driver = seed(offer("Python Developer", 1), offer("Java Developer", 2), offer("Kierowca", 3))
    rule = {"id": "mine", "when": {"categories": ["backend.python", "warehouse", "nonsense"]},
            "action": {"status": "interesting"}}

    rules.apply({"rules": [rule], "blacklist": {}}, USER)

    result = sorted(uid for uid in (python, driver) if db.get_offer(USER, uid)["status"] == "interesting")
    expected = sorted([python, driver])
    assert result == expected


def test_a_rule_keeps_only_known_categories():
    [rule] = normalize_rules([{"id": "r", "when": {"categories": ["backend", "backend.java", "nonsense"]},
                               "action": {"starred": 1}}])

    result = rule["when"]["categories"]

    expected = ["backend"]
    assert result == expected


# ----------------------------------------------------------------- migration v15

def _stored(settings: dict) -> None:
    with db.connect() as con:
        con.execute("INSERT OR REPLACE INTO user_settings(user_id, settings, updated_at) VALUES (?,?,?)",
                    (USER, json.dumps(settings), db.now()))
        con.execute("UPDATE offers SET category='other', subcategory=NULL")
        con.execute("UPDATE meta SET value='14' WHERE key='schema_version'")


def _settings() -> dict:
    with db.connect() as con:
        return json.loads(con.execute("SELECT settings FROM user_settings WHERE user_id=?", (USER,)).fetchone()[0])


def test_migration_v15_fills_the_categories_of_saved_offers(seed):
    uid, = seed(offer("Magazynier", 1))
    _stored({})

    db.init()

    result = category_of(uid)
    expected = ("warehouse", "warehouse.worker")
    assert result == expected


def test_migration_v15_turns_job_title_groups_into_categories(seed):
    seed(offer("Magazynier", 1))
    _stored({
        "title_groups": [{"name": "Python", "patterns": ["python"]},
                         {"name": "Ogrodnicy", "patterns": ["ogrodnik"]}],
        "rules": [{"id": "py", "name": "Python", "when": {"group": "python", "remote": True},
                   "action": {"starred": 1}},
                  {"id": "garden", "name": "Gardeners", "when": {"group": "Ogrodnicy"},
                   "action": {"status": "rejected"}}],
        "saved_views": [{"name": "Py", "path": "/offers/remote?group=Python&cv=best"},
                        {"name": "Garden", "path": "/offers/all?group=Ogrodnicy"}],
    })

    db.init()
    db.init()  # a second start changes nothing

    settings = _settings()
    py, garden = settings["rules"]
    result = ("title_groups" in settings, py["when"], (garden["enabled"], garden["name"], garden["when"]),
              [v["path"] for v in settings["saved_views"]])
    expected = (False, {"remote": True, "categories": ["backend.python"]},
                (False, "Gardeners (pick its categories)", {}),
                ["/offers/remote?cv=best&categories=backend.python", "/offers/all"])
    assert result == expected


def test_migration_v15_uses_the_old_default_groups_of_an_account_without_its_own(seed):
    seed(offer("Magazynier", 1))
    _stored({"rules": [{"id": "w", "when": {"group": "Warehouse"}, "action": {"status": "hidden"}}]})

    db.init()

    result = _settings()["rules"][0]["when"]
    expected = {"categories": ["warehouse"]}
    assert result == expected


@pytest.mark.parametrize("group, expected", [
    ({"name": "Data / BI", "patterns": ["data", "bi", "etl"]}, ["data"]),
    ({"name": "Frontend / Fullstack", "patterns": ["frontend", "react", "fullstack"]}, ["fullstack", "frontend"]),
    ({"name": "Tester / QA", "patterns": ["tester", "qa"]}, ["qa"]),
    ({"name": "Ogrodnicy", "patterns": ["ogrodnik"]}, []),
])
def test_a_job_title_group_becomes_the_categories_of_its_name_and_patterns(group, expected):
    result = db_migrate_categories.categories_of_group(group)

    assert result == expected
