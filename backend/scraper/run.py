"""Fetch offers without the panel – for Windows Task Scheduler (refresh.bat) and the Docker scheduler.

    python -m scraper.run                 # wszystkie włączone portale
    python -m scraper.run --only justjoin,pracuj
"""
import argparse

from .runner import RUNNER


def main():
    ap = argparse.ArgumentParser(description="Pobierz nowe oferty pracy")
    ap.add_argument("--only", help="lista portali po przecinku, np. justjoin,nofluffjobs")
    ap.add_argument("--alive-only", action="store_true", help="tylko sprawdź, czy zapisane oferty są aktualne")
    ap.add_argument("--no-alive", action="store_true", help="nie sprawdzaj aktualności po pobraniu")
    args = ap.parse_args()
    if args.alive_only:
        print(RUNNER.run_alive())
        return
    only = [x.strip() for x in args.only.split(",")] if args.only else None
    stats = RUNNER.run(only, check_alive=False if args.no_alive else None)
    bad = [k for k, s in stats.items() if s.get("error")]
    print("\nSummary:")
    for k, s in stats.items():
        print(f"  {k:12} found {s['found']:4}  new {s['new']:4}  {('ERROR: ' + s['error']) if s['error'] else ''}")
    raise SystemExit(1 if bad and len(bad) == len(stats) else 0)


if __name__ == "__main__":
    main()
