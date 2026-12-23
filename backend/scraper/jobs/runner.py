"""Running the scrape: all (or selected) job boards one after another, saving to the database, progress log.

Fetching and the online check are shared by every account; afterwards the commute, the automatic rules and the
e-mail run once per account, each with that account's own settings (settings_store).
"""
from __future__ import annotations

import threading
from collections import deque
from datetime import datetime

from scraper.settings import config, search_phrases, settings_store
from scraper.storage import db, db_checks, offer_cache
from scraper.jobs import fetch_source, run_options
from scraper.parsing import models
from scraper.accounts import users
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
        cfg = search_phrases.with_phrases(config.load())  # own phrases + the picked roles and skills
        models.EXTRA_CITIES = cfg.get("extra_cities") or {}
        db.init()
        enabled = _enabled_sources(cfg, only)
        started = db.now()
        self.state.update(running=True, done=0, total=len(enabled), started=started, finished="", stats={},
                          alive={}, phase="scrape")
        self.log(f"Start: {len(enabled)} job boards, {len(cfg.get('keywords', []))} phrases")
        ctx = Context(cfg, self.log, self._stop.is_set)
        self._warm_cache(ctx)
        stats = self._fetch_all(enabled, ctx, cfg, started)
        if run_options.is_alive_check_wanted(cfg, check_alive) and not self._stop.is_set():
            self._alive(run_options.alive_config(), None)
        self.state.update(travel={}, rules={}, notify={}, google={})
        self._after_fetch_all(started)
        self.state.update(current="", finished=db.now(), phase="")
        self.log("Done.")
        return stats

    def _warm_cache(self, ctx: Context) -> None:
        warmed = ctx.cache.warm_expired(db_checks.dead_urls)
        if warmed:
            self.log(f"Cache: {warmed} expired offers copied from the database to Redis")

    def _fetch_all(self, enabled: list, ctx: Context, cfg: dict, started: str) -> dict:
        """Every enabled job board one after another; the run is saved even when one of them blows up."""
        stats: dict = {}
        try:
            for cls in enabled:
                if self._stop.is_set():
                    self.log("Stopped on request")
                    break
                self.state["current"] = cls.name
                stats[cls.key] = fetch_source.run_source(cls, ctx, cfg, self.log)
                self.state["stats"] = stats
                self.state["done"] += 1
        finally:
            ctx.close()
            db.save_run(started, stats)
            self.log(f"Fetching finished. New offers: {run_options.new_total(stats)}")
        return stats

    def _after_fetch_all(self, started: str) -> None:
        for user_id in users.all_ids():
            if self._stop.is_set():
                break
            self._after_fetch(user_id, started)

    def _after_fetch(self, user_id: int, started: str) -> None:
        """One account's part after a fetch: commute from their home, their rules, their e-mails, Google."""
        ucfg = settings_store.load(user_id)
        if run_options.is_travel_after_fetch(ucfg) and not self._stop.is_set():
            self._travel(ucfg, user_id, None)
        if run_options.is_rules_auto(ucfg) and not self._stop.is_set():
            self._rules(ucfg, user_id)
        if not self._stop.is_set():
            self._mail(settings_store.load(user_id), user_id, started)

    def _mail(self, cfg: dict, user_id: int, started: str) -> None:
        """After the rules (they decide what is starred): the SMTP notification, then Google."""
        self._notify(cfg, user_id, started)
        if not self._stop.is_set():
            self._google(cfg, user_id)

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
        self.state["travel"] = run_options.added(self.state.get("travel") or {}, res)
        return res

    def run_alive(self, uids: list[str] | None = None) -> dict:
        db.init()
        cfg = run_options.alive_config()
        self.state.update(running=True, done=0, total=0, started=db.now(), finished="", stats={}, alive={})
        try:
            return self._alive(cfg, uids)
        finally:
            self.state.update(current="", finished=db.now(), phase="")

    def _alive(self, cfg: dict, uids: list[str] | None) -> dict:
        from scraper.jobs.alive_run import run_check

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

    def _google(self, cfg: dict, user_id: int) -> dict:
        """The top-offers e-mail and interview invitations from Gmail (when the account connected Google)."""
        from scraper.google import google_jobs
        try:
            res = google_jobs.after_fetch(cfg, user_id, self.log)
        except Exception as e:
            self.log(f"Google: error – {e}")
            res = {"error": str(e)}
        self.state.setdefault("google", {})[user_id] = res
        return res


def _enabled_sources(cfg: dict, only: list[str] | None) -> list:
    return [cls for cls in ALL if run_options.is_source_enabled(cfg, cls, only)]


RUNNER = Runner()
