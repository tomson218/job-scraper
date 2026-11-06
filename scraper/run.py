"""Scrapowanie bez panelu – do Harmonogramu zadań Windows (odswiez.bat).

    python -m scraper.run                 # wszystkie włączone portale
    python -m scraper.run --only justjoin,pracuj
"""
import argparse

from .runner import RUNNER


def main():
    ap = argparse.ArgumentParser(description="Pobierz nowe oferty pracy")
    ap.add_argument("--only", help="lista portali po przecinku, np. justjoin,nofluffjobs")
    args = ap.parse_args()
    only = [x.strip() for x in args.only.split(",")] if args.only else None
    stats = RUNNER.run(only)
    bad = [k for k, s in stats.items() if s.get("error")]
    print("\nPodsumowanie:")
    for k, s in stats.items():
        print(f"  {k:12} znaleziono {s['found']:4}  nowych {s['new']:4}  {('BŁĄD: ' + s['error']) if s['error'] else ''}")
    raise SystemExit(1 if bad and len(bad) == len(stats) else 0)


if __name__ == "__main__":
    main()
