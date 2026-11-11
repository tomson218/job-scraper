"""Uruchamianie scrapowania: wszystkie (albo wybrane) portale po kolei, zapis do bazy, log postępu."""
from __future__ import annotations

import threading
import time
import traceback
from collections import deque
from datetime import datetime

from . import config, db, models
from .models import match_keywords, is_excluded
from .sources import ALL
from .sources.base import Context


class Runner:
    """Jedno scrapowanie naraz. Panel odpytuje status() co sekundę."""

    def __init__(self):
        self._thread: threading.Thread | None = None
        self._stop = threading.Event()
        self.log_lines: deque[str] = deque(maxlen=400)
        self.state = {"running": False, "current": "", "done": 0, "total": 0, "phase": "",
                      "started": "", "finished": "", "stats": {}, "alive": {}}

    # ----------------------------------------------------------- API dla panelu
    def start(self, only: list[str] | None = None) -> bool:
        return self._start(self.run, only)

    def start_alive(self, uids: list[str] | None = None) -> bool:
        """Samo sprawdzanie aktualności (przycisk w panelu)."""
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

    # ----------------------------------------------------------- właściwa praca
    def run(self, only: list[str] | None = None, check_alive: bool | None = None) -> dict:
        cfg = config.load()
        models.EXTRA_CITIES = cfg.get("extra_cities") or {}
        db.init()
        enabled = [c for c in ALL if cfg["sources"].get(c.key, {}).get("enabled", True)
                   and (not only or c.key in only)]
        started = db.now()
        self.state.update(running=True, done=0, total=len(enabled), started=started, finished="", stats={},
                          alive={}, phase="scrape")
        self.log(f"Start: {len(enabled)} portali, {len(cfg.get('keywords', []))} fraz")
        ctx = Context(cfg, self.log, self._stop.is_set)
        stats: dict = {}
        try:
            for cls in enabled:
                if self._stop.is_set():
                    self.log("Zatrzymano na żądanie")
                    break
                self.state["current"] = cls.name
                stats[cls.key] = self._run_source(cls, ctx, cfg)
                self.state["stats"] = stats
                self.state["done"] += 1
        finally:
            ctx.close()
            db.save_run(started, stats)
            new_total = sum(s.get("new", 0) for s in stats.values())
            self.log(f"Pobieranie zakończone. Nowych ofert: {new_total}")
        if check_alive is None:
            check_alive = (cfg.get("alive_check") or {}).get("after_scrape", True)
        if check_alive and not self._stop.is_set():
            self._alive(cfg, None)
        self.state.update(current="", finished=db.now(), phase="")
        self.log("Koniec.")
        return stats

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

        self.state.update(phase="alive", current="sprawdzam, czy oferty są aktualne", done=0, total=0)
        try:
            res = run_check(cfg, self.log, self._stop.is_set, uids, progress)
        except Exception as e:
            self.log(f"Aktualność: błąd – {e}")
            res = {"error": str(e)}
        self.state["alive"] = res
        return res

    def _run_source(self, cls, ctx: Context, cfg: dict) -> dict:
        t0 = time.time()
        src = cls(ctx)
        try:
            offers = src.fetch()
        except Exception as e:
            from .sources.base import short_error
            msg = short_error(e)
            self.log(f"[{cls.name}] BŁĄD: {msg}")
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
                continue  # np. OLX: wyszukiwarka zwraca dużo nietrafionych ogłoszeń
            o.keywords = sorted({*o.keywords, *extra})
            prev = unique.get(o.uid)
            if prev:
                prev.keywords = sorted({*prev.keywords, *o.keywords})
            else:
                unique[o.uid] = o
                kept.append(o)
        new = db.upsert(kept)
        self.log(f"[{cls.name}] znaleziono {len(kept)}, nowych {new} ({time.time() - t0:.0f} s)")
        return {"found": len(kept), "new": new, "error": "", "secs": round(time.time() - t0)}


RUNNER = Runner()
