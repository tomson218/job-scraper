"""Fetch offers without the panel – for Windows Task Scheduler (refresh.bat) and the Docker scheduler.

    python -m scraper.jobs.run                 # all enabled job boards
    python -m scraper.jobs.run --only justjoin,pracuj
"""
import argparse

from scraper.jobs.runner import RUNNER


def _args() -> argparse.Namespace:
    ap = argparse.ArgumentParser(description="Fetch new job offers")
    ap.add_argument("--only", help="comma-separated job boards, e.g. justjoin,nofluffjobs")
    ap.add_argument("--alive-only", action="store_true", help="only check whether saved offers are still online")
    ap.add_argument("--no-alive", action="store_true", help="do not run the online check after fetching")
    return ap.parse_args()


def _only(args: argparse.Namespace) -> list[str] | None:
    return [x.strip() for x in args.only.split(",")] if args.only else None


def _check_alive(args: argparse.Namespace) -> bool | None:
    """--no-alive switches the check off; otherwise the settings decide."""
    return False if args.no_alive else None


def _summary_line(key: str, s: dict) -> str:
    error = ("ERROR: " + s["error"]) if s["error"] else ""
    return f"  {key:12} found {s['found']:4}  new {s['new']:4}  {error}"


def is_every_source_failed(stats: dict) -> bool:
    bad = [k for k, s in stats.items() if s.get("error")]
    return bool(bad) and len(bad) == len(stats)


def main():
    args = _args()
    if args.alive_only:
        print(RUNNER.run_alive())
        return
    stats = RUNNER.run(_only(args), check_alive=_check_alive(args))
    print("\nSummary:")
    for k, s in stats.items():
        print(_summary_line(k, s))
    raise SystemExit(1 if is_every_source_failed(stats) else 0)


if __name__ == "__main__":
    main()
