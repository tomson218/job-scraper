"""README screenshots and the animated tour, taken from the panel running on made-up demo data (dark theme).

    .venv\\Scripts\\python.exe scripts\\readme_media\\run.py              everything: build, screenshots, tour
    .venv\\Scripts\\python.exe scripts\\readme_media\\run.py --no-build   reuse frontend/dist
    .venv\\Scripts\\python.exe scripts\\readme_media\\run.py 04 18        only the screenshots whose names start so
    .venv\\Scripts\\python.exe scripts\\readme_media\\run.py --tour       only the tour
    .venv\\Scripts\\python.exe scripts\\readme_media\\run.py --video      also the tour as a WebM video (not committed)

Needs a local Python environment in .venv (backend/requirements.txt, Playwright + Chromium) and Node for the build.
Your data/ folder is never used, and the browser opens nothing but the local demo panel.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from playwright.sync_api import Browser, sync_playwright

import shots
import tour
from browser import DESKTOP, PHONE, log_in, new_context
from demo_server import ROOT, build_frontend, demo_panel

OUT = ROOT / "screenshots"


def is_wanted(name: str, prefixes: list[str]) -> bool:
    return not prefixes or any(name.startswith(p) for p in prefixes)


def _take(browser: Browser, base: str, size: dict, catalogue: dict, prefixes: list[str], *, logged_in: bool) -> None:
    wanted = {name: shot for name, shot in catalogue.items() if is_wanted(name, prefixes)}
    if not wanted:
        return
    context = new_context(browser, base, size)
    page = context.new_page()
    if logged_in:
        log_in(page)
    for name, shot in wanted.items():
        print(f"  {name}")
        shot(page, OUT / name)
        page.unroute_all()
        page.keyboard.press("Escape")
    context.close()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("only", nargs="*", help="screenshot name prefixes, e.g. 04 18")
    parser.add_argument("--no-build", action="store_true", help="use the existing frontend/dist")
    parser.add_argument("--tour", action="store_true", help="only the animated tour")
    parser.add_argument("--video", action="store_true", help="also save the tour as screenshots/tour.webm")
    args = parser.parse_args()
    if not args.no_build:
        build_frontend()
    with demo_panel() as base, sync_playwright() as p:
        browser = p.chromium.launch()
        if not args.tour:
            print("Screenshots:")
            _take(browser, base, DESKTOP, shots.LOGGED_OUT, args.only, logged_in=False)
            _take(browser, base, DESKTOP, shots.DESKTOP, args.only, logged_in=True)
            _take(browser, base, PHONE, shots.PHONE, args.only, logged_in=True)
        if args.tour or not args.only:
            print("Tour:")
            for path in tour.record(browser, base, OUT, video=args.video):
                print(f"  {path.name} ({path.stat().st_size // 1024} kB)")
        browser.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
