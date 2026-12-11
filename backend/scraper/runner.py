"""Running the scrape: all (or selected) job boards one after another, saving to the database, progress log."""
from __future__ import annotations

import threading
import time
import traceback
from collections import deque
from datetime import datetime

from . import config, db, models
from .detect import match_keywords, is_excluded
from .sources import ALL
from .sources.base import Context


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
        self._thread = threading.Thread(target=target, args=(arg,), daemon=True)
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
            self._alive(cfg, None)
        if (cfg.get("travel") or {}).get("after_scrape", True) and not self._stop.is_set():
            self._travel(cfg, None)
        if cfg.get("rules_auto", True) and not self._stop.is_set():
            self._rules(config.load())
        if not self._stop.is_set():
            self._notify(config.load(), started)
        self.state.update(current="", finished=db.now(), phase="")
        self.log("Done.")
        return stats

    def _backup(self) -> None:
        """A failed backup is reported, but does not stop the fetch."""
        from . import backup
        try:
            folder = backup.create()
        except Exception as e:
            self.log(f"Backup: error – {e}")
            return
        if folder:
            self.log(f"Backup: saved to {folder}")

    def start_travel(self,uids: list[str] | None = None) -> bool:
        """Commute computation only (button in the panel)."""
        return self._start(self.run_travel, uids)

    def run_travel(self, uids: list[str] | None = None) -> dict:
        cfg = config.load()
        db.init()
        self.state.update(running=True, done=0, total=0, started=db.now(), finished="", stats={}, alive={})
        try:
            return self._travel(cfg, uids)
        finally:
            self.state.update(current="", finished=db.now(), phase="")

    def _travel(self, cfg: dict, uids: list[str] | None) -> dict:
        from . import travel
        self.state.update(phase="travel", current="computing distance and driving time", done=0, total=0)
        try:
            res = travel.run(cfg, self.log, self._stop.is_set, uids)
        except Exception as e:
            self.log(f"Commute: error – {e}")
            res = {"error": str(e)}
        self.state["travel"] = res
        return res

    def run_alive(self, uids: list[str] | None = None) -> dict:
        cfg = config.load()
        db.init()
        self.state.update(running=True, done=0, total=0, started=db.now(), finished="", stats={}, alive={})
        try:
            return self._alive(cfg, uids)
        finally:
            self.state.update(current="", finished=db.now(), phase="")

    def _alive(self, cfg: dict, uids: list[str] | None) -> dict:
        from .alive import run_check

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

    def _rules(self, cfg: dict) -> dict:
        """Automatic rules + blacklists (after fetching and the liveness check – years of experience are known by then)."""
        from . import rules
        try:
            res = rules.apply(cfg)
        except Exception as e:
            self.log(f"Rules: error – {e}")
            return {"error": str(e)}
        names = rules.rule_names(cfg)
        if res["total"]:
            parts = ", ".join(f"{names.get(k, k)}: {n}" for k, n in res["by_rule"].items())
            self.log(f"Rules: changed {res['total']} offers ({parts})")
        else:
            self.log("Rules: nothing to change")
        self.state["rules"] = res
        return res

    def _notify(self, cfg: dict, since: str) -> dict:
        """Email with the new offers worth seeing (after the rules – they decide what is starred / interesting)."""
        from . import notify
        try:
            res = notify.run(cfg, since, self.log)
        except Exception as e:
            self.log(f"Notifications: error – {e}")
            res = {"error": str(e)}
        self.state["notify"] = res
        return res

    def _run_source(self, cls, ctx: Context, cfg: dict) -> dict:
        t0 = time.time()
        src = cls(ctx)
        try:
            offers = src.fetch()
        except Exception as e:
            from .sources.base import short_error
            msg = short_error(e)
            self.log(f"[{cls.name}] ERROR: {msg}")
            if not str(e):
                self.log(traceback.format_exc(limit=3))
            return {"found": 0, "new": 0, "error": msg, "secs": round(time.time() - t0)}

        kws = cfg.get("keywords", [])
        strict = cfg["sources"].get(cls.key, {}).get("strict_title_match", False)
        exclude = cfg.get("exclude_keywords", [])
        kept, unique = [], {}
        for o in offers:
            if not o.title or not o.url or is_excluded(o.title, exclude):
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


RUNNER = Runner()
