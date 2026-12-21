"""Quick test of every job board with one search phrase – nothing is saved to the database.

    python -m scraper.jobs.diagnose [phrase]      (in Docker: docker compose exec backend python -m ...)

The report is also written to data/diagnostics.txt – if a job board stops working,
that file shows exactly what went wrong."""
import copy
import time
import traceback

from scraper.settings import config
from scraper.storage import db
from scraper.settings.config import DATA_DIR
from scraper.sources import ALL
from scraper.sources.base import Context, short_error


def main(term: str = "Python"):
    db.init()
    cfg = copy.deepcopy(config.load())
    cfg["keywords"] = [term]
    cfg["max_pages"] = 1
    lines = [f"Diagnostics – phrase '{term}', {time.strftime('%Y-%m-%d %H:%M')}", ""]

    def log(msg):
        print("   ", msg, flush=True)

    ctx = Context(cfg, log, lambda: False)
    try:
        for cls in ALL:
            print(f"\n== {cls.name}", flush=True)
            t0 = time.time()
            try:
                if cls.key == "remotive":
                    db.set_meta("remotive_last_fetch", None)   # the test must skip the time limit
                offers = cls(ctx).fetch()
                ok = "OK " if offers else "EMPTY"
                lines.append(f"{ok:6} {cls.name:15} {len(offers):4} offers  ({time.time() - t0:.0f} s)")
                for o in offers[:3]:
                    lines.append(f"         - {o.title} | {o.company} | {o.location} | {o.salary_text} | {o.url}")
            except Exception as e:
                lines.append(f"ERROR  {cls.name:15} {short_error(e)}")
                lines.append("         " + traceback.format_exc(limit=4).replace("\n", "\n         "))
    finally:
        ctx.close()
    report = "\n".join(lines)
    out = DATA_DIR / "diagnostics.txt"
    out.write_text(report, encoding="utf-8")
    print("\n" + "=" * 70 + "\n" + report + f"\n\nSaved: {out}")


if __name__ == "__main__":
    import sys
    main(sys.argv[1] if len(sys.argv) > 1 else "Python")
