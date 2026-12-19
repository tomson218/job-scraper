"""Running the scrape: all (or selected) job boards one after another, saving to the database, progress log.

Fetching and the online check are shared by every account; afterwards the commute, the automatic rules and the
e-mail run once per account, each with that account's own settings (settings_store).
"""
from __future__ import annotations

import threading
import time
import traceback
from collections import deque
from datetime import datetime

from scraper.settings import config, settings_store
from scraper.storage import db, offer_cache
from scraper.parsing import models
from scraper.accounts import users
from scraper.parsing.detect import match_keywords, is_excluded
from scraper.sources import ALL
from scraper.sources.base import Context


def _then_refresh_reads(target, arg) -> None:
    """Runs a job; afterwards every cached offer list is out of date (the job may have changed anyone's offers)."""
    try:
        target(arg)
    finally:
        offer_cache.get().catalog_changed()


class Runner:
    """One scrape at a time. The panel polls status() every second."""

    def __init__(self):
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()
        self.log_lines: deque[str] = deque(maxlen=400)
        self.state = {"running": False, "current": "", "done": 0, "total": 0, "phase": "",
                      "started": "", "finished": "", "stats": {}, "alive": {}}

    # ----------------------------------------------------------- API for the panel
    def start(self, only: list[str] | None = None) -> bool:
        return self._start(self.run, only)

    def start_alive(self, uids: list[str] | None = None) -> bool:
        """Liveness check only (button in the panel)."""
        return self._start(self.run_alive, uids)

    def _start(self, target, arg) -> bool:
        if self.running:
            return False
        self._stop.clear()
        self._thread = threading.Thread(target=_then_refresh_reads, args=(target, arg), daemon=True)
        self._thread.start()
        return True

    def stop(self):
        self._stop.set()

    @property
    def running(self) -> bool:
        return bool(self._thread and self._thread.is_alive())

    def status(self) -> dict:
        return {**self.state, "running": self.running, "log": list(self.log_lines)[-120:]}

    def log(self, msg: str):
        line = f"{datetime.now():%H:%M:%S}  {msg}"
        self.log_lines.append(line)
        print(line, flush=True)

    # ----------------------------------------------------------- the actual work
    def run(self, only: list[str] | None = None, check_alive: bool | None = None) -> dict:
        self._backup()  # first: before the settings are loaded and the database is migrated
        cfg = config.load()
        models.EXTRA_CITIES = cfg.get("extra_cities") or {}
        db.init()
        enabled = [c for c in ALL if cfg["sources"].get(c.key, {}).get("enabled", True)
                   and (not only or c.key in only)]
        started = db.now()
        self.state.update(running=True, done=0, total=len(enabled), started=started, finished="", stats={},
                          alive={}, phase="scrape")
        self.log(f"Start: {len(enabled)} job boards, {len(cfg.get('keywords', []))} phrases")
        ctx = Context(cfg, self.log, self._stop.is_set)
        warmed = ctx.cache.warm_expired(db.dead_urls)
        if warmed:
            self.log(f"Cache: {warmed} expired offers copied from the database to Redis")
        stats: dict = {}
        try:
            for cls in enabled:
                if self._stop.is_set():
                    self.log("Stopped on request")
                    break
                self.state["current"] = cls.name
                stats[cls.key] = self._run_source(cls, ctx, cfg)
                self.state["stats"] = stats
                self.state["done"] += 1
        finally:
            ctx.close()
            db.save_run(started, stats)
            new_total = sum(s.get("new", 0) for s in stats.values())
            self.log(f"Fetching finished. New offers: {new_total}")
        if check_alive is None:
            check_alive = (cfg.get("alive_check") or {}).get("after_scrape", True)
        if check_alive and not self._stop.is_set():
            self._alive(_alive_config(), None)
        self.state.update(travel={}, rules={}, notify={})
        for user_id in users.all_ids():
            if self._stop.is_set():
                break
            self._after_fetch(user_id, started)
        self.state.update(current="", finished=db.now(), phase="")
        self.log("Done.")
        return stats

    def _after_fetch(self, user_id: int, started: str) -> None:
        """One account's part after a fetch: commute from their home, their rules, their e-mail."""
        ucfg = settings_store.load(user_id)
        if is_travel_after_fetch(ucfg) and not self._stop.is_set():
            self._travel(ucfg, user_id, None)
        if is_rules_auto(ucfg) and not self._stop.is_set():
            self._rules(ucfg, user_id)
        if not self._stop.is_set():
            self._notify(settings_store.load(user_id), user_id, started)

    def _backup(self) -> None:
        """A failed backup is reported, but does not stop the fetch."""
        from scraper.storage import backup
        try:
            folder = backup.create()
        except Exception as e:
            self.log(f"Backup: error – {e}")
            return
        if folder:
            self.log(f"Backup: saved to {folder}")

    def start_travel(self, user_id: int, uids: list[str] | None = None) -> bool:
        """Commute computation only, for one account (button in the panel)."""
        if self.running:
            return False
        self._stop.clear()
        self._thread = threading.Thread(target=self.run_travel, args=(user_id, uids), daemon=True)
        self._thread.start()
        return True

    def run_travel(self, user_id: int, uids: list[str] | None = None) -> dict:
        db.init()
        self.state.update(running=True, done=0, total=0, started=db.now(), finished="", stats={}, alive={},
                          travel={})
        try:
            return self._travel(settings_store.load(user_id), user_id, uids)
        finally:
            self.state.update(current="", finished=db.now(), phase="")

    def _travel(self, cfg: dict, user_id: int, uids: list[str] | None) -> dict:
        from scraper.jobs import travel
        self.state.update(phase="travel", current="computing distance and driving time", done=0, total=0)
        try:
            res = travel.run(cfg, user_id, self.log, self._stop.is_set, uids)
        except Exception as e:
            self.log(f"Commute: error – {e}")
            res = {"error": str(e)}
        self.state["travel"] = _added(self.state.get("travel") or {}, res)
        return res

    def run_alive(self, uids: list[str] | None = None) -> dict:
        db.init()
        cfg = _alive_config()
        self.state.update(running=True, done=0, total=0, started=db.now(), finished="", stats={}, alive={})
        try:
            return self._alive(cfg, uids)
        finally:
            self.state.update(current="", finished=db.now(), phase="")

    def _alive(self, cfg: dict, uids: list[str] | None) -> dict:
        from scraper.jobs.alive import run_check

        def progress(done, total):
            self.state.update(done=done, total=total)

        self.state.update(phase="alive", current="checking whether offers are still online", done=0, total=0)
        try:
            res = run_check(cfg, self.log, self._stop.is_set, uids, progress)
        except Exception as e:
            self.log(f"Online check: error – {e}")
            res = {"error": str(e)}
        self.state["alive"] = res
        return res

    def _rules(self, cfg: dict, user_id: int) -> dict:
        """One account's automatic rules + blacklists (after fetching and the liveness check – years of experience
        are known by then)."""
        from scraper.rules import rules
        try:
            res = rules.apply(cfg, user_id)
        except Exception as e:
            self.log(f"Rules: error – {e}")
            return {"error": str(e)}
        names = rules.rule_names(cfg)
        if res["total"]:
            parts = ", ".join(f"{names.get(k, k)}: {n}" for k, n in res["by_rule"].items())
            self.log(f"Rules: changed {res['total']} offers ({parts})")
        else:
            self.log("Rules: nothing to change")
        self.state.setdefault("rules", {})[user_id] = res
        return res

    def _notify(self, cfg: dict, user_id: int, since: str) -> dict:
        """One account's email with the new offers worth seeing (after the rules – they decide what is starred)."""
        from scraper.jobs import notify
        try:
            res = notify.run(cfg, user_id, since, self.log)
        except Exception as e:
            self.log(f"Notifications: error – {e}")
            res = {"error": str(e)}
        self.state.setdefault("notify", {})[user_id] = res
        return res

    def _run_source(self, cls, ctx: Context, cfg: dict) -> dict:
        t0 = time.time()
        src = cls(ctx)
        try:
            offers = src.fetch()
        except Exception as e:
            from scraper.sources.base import short_error
            msg = short_error(e)
            self.log(f"[{cls.name}] ERROR: {msg}")
            if not str(e):
                self.log(traceback.format_exc(limit=3))
            return {"found": 0, "new": 0, "error": msg, "secs": round(time.time() - t0)}

        expired = ctx.cache.expired_urls([o.url for o in offers])
        if expired:
            self.log(f"[{cls.name}] skipped {len(expired)} offers known to be expired")
        kws = cfg.get("keywords", [])
        strict = cfg["sources"].get(cls.key, {}).get("strict_title_match", False)
        exclude = cfg.get("exclude_keywords", [])
        kept, unique = [], {}
        for o in offers:
            if not o.title or not o.url or o.url in expired or is_excluded(o.title, exclude):
                continue
            extra = match_keywords(f"{o.title} {' '.join(o.tags)}", kws)
            if strict and not extra:
                continue  # e.g. OLX: the search returns many irrelevant ads
            o.keywords = sorted({*o.keywords, *extra})
            prev = unique.get(o.uid)
            if prev:
                prev.keywords = sorted({*prev.keywords, *o.keywords})
            else:
                unique[o.uid] = o
                kept.append(o)
        new = db.upsert(kept)
        self.log(f"[{cls.name}] found {len(kept)}, new {new} ({time.time() - t0:.0f} s)")
        return {"found": len(kept), "new": new, "error": "", "secs": round(time.time() - t0)}


def is_travel_after_fetch(cfg: dict) -> bool:
    return bool((cfg.get("travel") or {}).get("after_scrape", True))


def is_rules_auto(cfg: dict) -> bool:
    return bool(cfg.get("rules_auto", True))


def is_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _added(total: dict, part: dict) -> dict:
    """Commute statistics of several accounts added up (the panel shows one progress line)."""
    return {**total, **{k: total.get(k, 0) + v if is_number(v) else v for k, v in part.items()}}


def _alive_config() -> dict:
    """Shared settings + the excluding phrases of every account (each account's rules read only its own)."""
    cfg = config.load()
    phrases = settings_store.blacklist_phrases_of_everyone(users.all_ids())
    return {**cfg, "blacklist": {**(cfg.get("blacklist") or {}), "phrases": phrases}}


RUNNER = Runner()
