"""Checks whether the offers you follow are still online – `python -m scraper.jobs.check_offers starred|interesting`.

    python -m scraper.jobs.check_offers starred
    python -m scraper.jobs.check_offers interesting

A gone offer is removed from the starred / interesting lists by the check itself (storage/db_watch.release_gone).
"""
from __future__ import annotations

import argparse
from typing import Callable

from scraper.settings import config
from scraper.storage import db, db_watch
from scraper.common.predicates import is_present
from scraper.jobs.runner import RUNNER

#: what the user sees for each result of the check
VERDICT = {"ok": "online", "dead": "GONE", "unknown": "could not check"}
#: closes the report when something is gone
GONE_FOOTER = "Gone offers were removed from your starred and interesting lists (the note says why)."
TITLE = {"starred": "starred (favourite)", "interesting": "interesting"}


def _is_gone(offer: dict) -> bool:
    return offer["alive"] == "dead"


def _is_stale(offer: dict, started: str) -> bool:
    """No result saved since the check started – the check crashed or was skipped for this offer."""
    return not (offer["alive_checked"] or "") >= started


def _is_unchecked(offer: dict, started: str) -> bool:
    return offer["alive"] == "unknown" or _is_stale(offer, started)


def describe(offer: dict, started: str) -> str:
    verdict = "not checked" if _is_stale(offer, started) else VERDICT.get(offer["alive"] or "", "not checked")
    reason = f" ({offer['alive_note']})" if is_present(offer["alive_note"]) else ""
    company = f" – {offer['company']}" if is_present(offer["company"]) else ""
    return f"  [{verdict}] {offer['title']}{company}{reason}\n      {offer['url']}"


def _is_gone_now(offer: dict, started: str) -> bool:
    return _is_gone(offer) and not _is_stale(offer, started)


def _gone(offers: list[dict], started: str) -> list[dict]:
    return [o for o in offers if _is_gone_now(o, started)]


def _unchecked(offers: list[dict], started: str) -> list[dict]:
    return [o for o in offers if _is_unchecked(o, started)]


def report(group: str, offers: list[dict], started: str) -> str:
    """Offers that need attention first (gone, then not checked), then a count of the ones that are fine.

    `started`: when the check began – older results are not trusted.
    """
    gone = _gone(offers, started)
    unchecked = _unchecked(offers, started)
    fine = len(offers) - len(gone) - len(unchecked)
    lines = [f"\nResult – {TITLE[group]} offers: {len(offers)} checked, {fine} online, {len(gone)} gone, "
             f"{len(unchecked)} could not be checked."]
    lines += [describe(o, started) for o in gone + unchecked]
    if is_present(gone):
        lines.append(GONE_FOOTER)
    return "\n".join(lines)


def check(group: str, run_check: Callable[[list[str]], dict] = RUNNER.run_alive) -> str:
    """Checks every offer of the group again (even ones checked recently) and returns the report."""
    config.load()  # migrates an old config.json the same way as every other start
    db.init()
    # a command-line tool of the owner: it checks what user 1 (the first account) follows
    uids = [o["uid"] for o in db_watch.followed(group, db.LEGACY_OWNER_ID)]
    if not is_present(uids):
        return f"\nYou have no {TITLE[group]} offers."
    print(f"Checking {len(uids)} {TITLE[group]} offers – this takes a moment…", flush=True)
    started = db.now()
    run_check(uids)
    return report(group, db_watch.by_uids(uids), started)


def main() -> None:
    parser = argparse.ArgumentParser(description="Check whether the offers you follow are still online")
    parser.add_argument("group", choices=sorted(db_watch.GROUPS))
    print(check(parser.parse_args().group))


if __name__ == "__main__":
    main()
