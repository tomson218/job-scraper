"""The whole online check: every job board in its own thread, the offers of one board one by one with pauses."""
from __future__ import annotations

import random
import threading
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from typing import Callable
from urllib.parse import urlparse

import requests

from scraper.jobs.alive import check_one, has_saved_text, is_blocked, is_dead, is_ok, is_text_kept
from scraper.storage import cache, db_checks, db_watch
from scraper.web.net import BASE_HEADERS

# slower pace for boards that rate-limit quickly
HOST_DELAY = {"www.linkedin.com": (4.0, 7.0), "pl.linkedin.com": (4.0, 7.0), "linkedin.com": (4.0, 7.0)}
MAX_BLOCKED_IN_ROW = 5
MAX_THREADS = 8


def group_by_host(offers: list[dict]) -> dict[str, list[dict]]:
    by_host: dict[str, list[dict]] = defaultdict(list)
    for offer in offers:
        host = urlparse(offer["url"]).netloc
        by_host[host].append(offer)
    return by_host


def is_text_to_save(offer: dict, res: dict) -> bool:
    """A live offer someone applied to whose page text is not saved yet."""
    return is_ok(res) and is_text_kept(offer) and not has_saved_text(offer)


def save_result(offer: dict, res: dict) -> None:
    """Writes the check result (and the page text of offers we keep) to the database."""
    flags = res.get("flags") if is_ok(res) else None
    db_checks.save_alive(offer["uid"], res["state"], res.get("note", ""), res.get("req_years"), res.get("skills"),
                  flags, res.get("company_url", ""), res.get("english"), res.get("employment"))
    if is_text_to_save(offer, res):
        db_checks.save_page_text(offer["uid"], res.get("text", ""))
    if is_dead(res):
        cache.get().mark_expired([offer["url"]])
        db_watch.release_gone(offer["uid"])  # a gone offer leaves the starred / interesting lists
    if is_ok(res):
        cache.get().forget_expired(offer["url"])


class _Counter:
    """Statistics of one run, safe to update from several threads."""

    def __init__(self, total: int, progress: Callable[[int, int], None] | None):
        self.stats = {"checked": 0, "ok": 0, "dead": 0, "unknown": 0}
        self.total = total
        self.progress = progress
        self.lock = threading.Lock()

    def add(self, res: dict) -> None:
        with self.lock:
            self.stats["checked"] += 1
            self.stats[res["state"]] += 1
            if self.progress:
                self.progress(self.stats["checked"], self.total)


def _pause_before(index: int, min_pause: float, max_pause: float) -> None:
    """A pause between requests to one board (none before the first)."""
    if index > 0:
        time.sleep(random.uniform(min_pause, max_pause))


def _blocked_in_row(res: dict, blocked_so_far: int) -> int:
    return blocked_so_far + 1 if is_blocked(res) else 0


def _check_host(host: str, offers: list[dict], settings: dict, counter: _Counter,
                log: Callable[[str], None], should_stop: Callable[[], bool]) -> None:
    """Checks the offers of one job board one by one, with pauses."""
    session = requests.Session()
    session.headers.update(BASE_HEADERS)
    min_pause, max_pause = HOST_DELAY.get(host, settings["delay"])
    blocked_in_row = 0

    for index, offer in enumerate(offers):
        if should_stop():
            return
        _pause_before(index, min_pause, max_pause)

        res = check_one(session, offer["source"], offer["url"], settings["markers"], settings["phrases"])
        save_result(offer, res)
        counter.add(res)

        if is_dead(res):
            log(f"  ✕ {offer['title'][:60]} – {res['note']}")

        blocked_in_row = _blocked_in_row(res, blocked_in_row)
        if blocked_in_row >= MAX_BLOCKED_IN_ROW:
            log(f"  {host}: blocked {MAX_BLOCKED_IN_ROW} times in a row – the rest will be checked next time")
            return


def _check_settings(cfg: dict, alive_config: dict) -> dict:
    return {
        "delay": tuple(alive_config.get("delay_seconds", (1.0, 2.5))),
        "markers": alive_config.get("expired_markers") or [],
        "phrases": (cfg.get("blacklist") or {}).get("phrases") or [],
    }


def _check_hosts(by_host: dict[str, list[dict]], settings: dict, counter: _Counter,
                 log: Callable[[str], None], should_stop: Callable[[], bool]) -> None:
    """Every board in its own thread."""
    with ThreadPoolExecutor(max_workers=min(MAX_THREADS, len(by_host))) as executor:
        futures = [executor.submit(_check_host, host, host_offers, settings, counter, log, should_stop)
                   for host, host_offers in by_host.items()]
        for future in futures:
            try:
                future.result()
            except Exception as error:  # an error in one site does not stop the rest
                log(f"  check error: {error}")


def run_check(cfg: dict, log: Callable[[str], None], should_stop: Callable[[], bool],
              uids: list[str] | None = None, progress: Callable[[int, int], None] | None = None) -> dict:
    """Checks offers not checked for a long time (or specific uids). Returns statistics."""
    alive_config = cfg.get("alive_check") or {}
    hours = float(alive_config.get("hours", 24))
    max_per_run = int(alive_config.get("max_per_run", 400))
    offers = db_checks.offers_to_check(hours, max_per_run, uids)

    if not offers:
        log("Online check: nothing to check (everything was checked recently)")
        return {"checked": 0, "ok": 0, "dead": 0, "unknown": 0}

    settings = _check_settings(cfg, alive_config)
    by_host = group_by_host(offers)
    counter = _Counter(len(offers), progress)

    log(f"Online check: checking {len(offers)} offers on {len(by_host)} sites…")
    if progress:
        progress(0, len(offers))

    _check_hosts(by_host, settings, counter, log, should_stop)

    stats = counter.stats
    log(f"Online check: checked {stats['checked']}, expired {stats['dead']}, could not check {stats['unknown']}")
    return stats
