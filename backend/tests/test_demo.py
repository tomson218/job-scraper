"""The demo data (scraper/demo): made-up offers for screenshots, only ever written to an empty data folder."""
from __future__ import annotations

from scraper.accounts import users
from scraper.demo import catalog, seed
from scraper.storage import db_read


def test_demo_offers_are_the_same_every_time():
    result = [o.title for o in catalog.offers()] == [o.title for o in catalog.offers()]

    expected = True
    assert result == expected


def test_demo_account_gets_offers_in_every_status():
    seed.seed()
    demo = users.authenticate(seed.EMAIL, seed.PASSWORD)

    offers, _ = db_read.query_offers(demo["id"], status="all", limit=500)

    result = sorted({o["status"] for o in offers})
    expected = ["applied", "expired", "hidden", "interesting", "interview", "new", "rejected"]
    assert result == expected


def test_demo_refuses_a_database_that_already_has_offers(sample_offers):
    result = seed.main()

    expected = 1
    assert result == expected


def test_demo_has_a_reposted_ad_you_rejected_before():
    uids = seed.seed()
    demo = users.authenticate(seed.EMAIL, seed.PASSWORD)

    offers, _ = db_read.query_offers(demo["id"], status="all", limit=500)

    result = next(o["repost"]["kind"] for o in offers if o["uid"] == uids[-1])
    expected = "rejected"
    assert result == expected
