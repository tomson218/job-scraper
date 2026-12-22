"""A short tour of the most important things in the panel, as an animated PNG (README) and, on request, a WebM video.

The same steps drive both: the APNG gets one frame after every step, the video records everything in between.
"""
from __future__ import annotations

import re
import shutil
import tempfile
from pathlib import Path
from typing import Callable

from playwright.sync_api import Browser, Page

import apng
from browser import log_in, more_action, new_context, scroll_to, settle, toggle_filters

SIZE = dict(viewport={"width": 1200, "height": 760}, device_scale_factor=1)
#: (what the step shows, how long its frame stays, what to do)
Step = tuple[str, int, Callable[[Page], None]]


def _list(page: Page):
    return page.get_by_role("checkbox", name="Select all on this page")


def _offers(page: Page) -> None:
    page.goto("/offers/active?cv=best")
    settle(page)


def _to_list(page: Page) -> None:
    scroll_to(page, _list(page))


def _data_group(page: Page) -> None:
    page.evaluate("window.scrollTo(0, 0)")
    bar = page.get_by_role("navigation", name="Job categories")
    bar.get_by_role("combobox", name="Job categories").click()
    page.get_by_role("checkbox", name=re.compile(r"^Data & BI")).click()
    page.keyboard.press("Escape")
    settle(page)


def _sort_by_fit(page: Page) -> None:
    toggle_filters(page)
    page.get_by_label("Sorting").click()
    page.get_by_role("option", name="Best CV match").click()
    settle(page)
    toggle_filters(page)
    _to_list(page)


def _missing_skills(page: Page) -> None:
    page.locator("article", has_text="Missing:").first.locator("[data-slot=tooltip-trigger]").first.hover()
    settle(page, 700)


def _star_and_mark(page: Page) -> None:
    page.mouse.move(0, 0)
    card = page.locator("article").first
    card.get_by_role("button", name="Starred", exact=True).click()
    card.get_by_role("button", name="Interesting", exact=True).click()
    settle(page, 400)


def _applied(page: Page) -> None:
    page.goto("/offers/applied")
    settle(page)
    _to_list(page)


def _history(page: Page) -> None:
    more_action(page, page.locator("article").first, "History")


def _interview(page: Page) -> None:
    page.keyboard.press("Escape")
    page.goto("/offers/interview")
    settle(page)
    _to_list(page)


def _statistics(page: Page) -> None:
    page.goto("/statistics")
    settle(page, 900)


def _market(page: Page) -> None:
    page.goto("/market")
    settle(page, 900)


STEPS: list[Step] = [
    ("the offer list with the CV match", 2600, _offers),
    ("cards: salary vs typical pay, badges", 2600, _to_list),
    ("one job category", 2000, _data_group),
    ("best CV match first", 2400, _sort_by_fit),
    ("what the CV lacks", 2600, _missing_skills),
    ("star it, mark it interesting", 1800, _star_and_mark),
    ("applied offers and follow-ups", 2400, _applied),
    ("the history of an application", 2600, _history),
    ("upcoming interviews", 2400, _interview),
    ("statistics", 2600, _statistics),
    ("the market: skills and pay", 2800, _market),
]


def record(browser: Browser, base: str, out_dir: Path, *, video: bool = False) -> list[Path]:
    """Plays the tour once; returns the files written (the animated PNG, and the WebM video when asked for)."""
    video_dir = Path(tempfile.mkdtemp(prefix="job-offers-tour-"))
    recording = dict(record_video_dir=str(video_dir), record_video_size=SIZE["viewport"]) if video else {}
    context = new_context(browser, base, SIZE, **recording)
    page = context.new_page()
    log_in(page)
    frames = []
    for _, milliseconds, act in STEPS:
        act(page)
        frames.append(apng.Frame(page.screenshot(), milliseconds))
        page.wait_for_timeout(milliseconds // 2)  # the video lingers a little on each step too
    context.close()
    animation = out_dir / "tour.png"
    apng.save(frames, animation)
    written = [animation]
    if video:
        webm = out_dir / "tour.webm"
        shutil.move(page.video.path(), webm)
        written.append(webm)
    shutil.rmtree(video_dir, ignore_errors=True)
    return written
