"""Szybki test każdego portalu jedną frazą – bez zapisu do bazy.

    python -m scraper.diagnose            (albo diagnostyka.bat)

Wynik ląduje też w data/diagnostyka.txt – jeśli któryś portal nie działa,
ten plik pokazuje dokładnie, co poszło nie tak."""
import copy
import time
import traceback

from . import config, db
from .config import DATA_DIR
from .sources import ALL
from .sources.base import Context, short_error


def main(term: str = "Python"):
    db.init()
    cfg = copy.deepcopy(config.load())
    cfg["keywords"] = [term]
    cfg["max_pages"] = 1
    lines = [f"Diagnostyka – fraza „{term}”, {time.strftime('%Y-%m-%d %H:%M')}", ""]

    def log(msg):
        print("   ", msg, flush=True)

    ctx = Context(cfg, log, lambda: False)
    try:
        for cls in ALL:
            print(f"\n== {cls.name}", flush=True)
            t0 = time.time()
            try:
                if cls.key == "remotive":
                    db.set_meta("remotive_last_fetch", None)   # test ma pominąć limit czasowy
                offers = cls(ctx).fetch()
                ok = "OK " if offers else "PUSTO"
                lines.append(f"{ok:6} {cls.name:15} {len(offers):4} ofert  ({time.time() - t0:.0f} s)")
                for o in offers[:3]:
                    lines.append(f"         - {o.title} | {o.company} | {o.location} | {o.salary_text} | {o.url}")
            except Exception as e:
                lines.append(f"BŁĄD   {cls.name:15} {short_error(e)}")
                lines.append("         " + traceback.format_exc(limit=4).replace("\n", "\n         "))
    finally:
        ctx.close()
    report = "\n".join(lines)
    (DATA_DIR / "diagnostyka.txt").write_text(report, encoding="utf-8")
    print("\n" + "=" * 70 + "\n" + report + f"\n\nZapisano: {DATA_DIR / 'diagnostyka.txt'}")


if __name__ == "__main__":
    import sys
    main(sys.argv[1] if len(sys.argv) > 1 else "Python")
