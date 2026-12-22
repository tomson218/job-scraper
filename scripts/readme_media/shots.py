"""The README screenshots: file name -> what to do in the panel before taking it (made-up demo data, dark theme)."""
from __future__ import annotations

import re
from pathlib import Path
from typing import Callable
from urllib.parse import quote

from playwright.sync_api import Page

from browser import fake_online_check, more_action, open_view, scroll_to, settle, toggle_filters
from scraper.demo import catalog

Shot = Callable[[Page, Path], None]

SKILLS = "Python,SQL,Docker,Airflow,Spark,Power BI,dbt,Pandas"


def _list(page: Page):
    return page.get_by_role("checkbox", name="Select all on this page")


def _viewport(page: Page, out: Path) -> None:
    page.screenshot(path=out)


def _full(page: Page, out: Path) -> None:
    page.screenshot(path=out, full_page=True)


def _list_of(path: str) -> Shot:
    def shot(page: Page, out: Path) -> None:
        open_view(page, path)
        scroll_to(page, _list(page))
        _viewport(page, out)
    return shot


def register(page: Page, out: Path) -> None:
    open_view(page, "/register")
    _viewport(page, out)


def login(page: Page, out: Path) -> None:
    open_view(page, "/login")
    _viewport(page, out)


def filters(page: Page, out: Path) -> None:
    open_view(page, "/offers/active?employment=full&english=b,none&max_min=60")
    toggle_filters(page)
    scroll_to(page, page.get_by_role("group", name="Contract"))
    _viewport(page, out)
    toggle_filters(page)


def one_card(page: Page, out: Path) -> None:
    first = catalog.offers()[0]
    open_view(page, f"/offers/all?q={quote(first.company)}")
    scroll_to(page, _list(page))
    _viewport(page, out)


def check_tab(page: Page, out: Path) -> None:
    fake_online_check(page)
    open_view(page, "/offers/remote")
    page.get_by_role("button", name="Check this tab").click()
    settle(page, 900)
    _viewport(page, out)


def bulk(page: Page, out: Path) -> None:
    open_view(page, "/offers/active?cv=best")
    scroll_to(page, _list(page))
    for box in page.get_by_label("Select offer").all()[:3]:
        box.click()
    settle(page)
    _viewport(page, out)


def history(page: Page, out: Path) -> None:
    open_view(page, "/offers/applied")
    more_action(page, page.locator("article").first, "History")
    _viewport(page, out)


def interview_date(page: Page, out: Path) -> None:
    open_view(page, "/offers/interview")
    more_action(page, page.locator("article").first, "Interview date")
    _viewport(page, out)


def statistics(page: Page, out: Path) -> None:
    open_view(page, "/statistics")
    _full(page, out)


def market(page: Page, out: Path) -> None:
    open_view(page, "/market")
    _full(page, out)


def rules(page: Page, out: Path) -> None:
    open_view(page, "/settings")
    page.add_style_tag(content=".sticky-bar { display: none !important }")  # the save bar would cover the rules
    section = page.locator("section", has=page.get_by_role("heading", name="Automatic rules")).last
    section.scroll_into_view_if_needed()
    section.screenshot(path=out)


def expired(page: Page, out: Path) -> None:
    """The "Expired" tab: offers gone from their job board, with the EXPIRED label and the end date."""
    open_view(page, "/offers/expired")
    scroll_to(page, _list(page))
    _viewport(page, out)


def header(page: Page, out: Path) -> None:
    """The top of the panel for an admin: role badge, fetch / online check, tabs with "Expired", "Check expired offers"."""
    open_view(page, "/offers/active")
    page.screenshot(path=out, clip={"x": 0, "y": 0, "width": 1280, "height": 360})


def rule_conditions(page: Page, out: Path) -> None:
    """One rule unfolded: where, abroad, English, working time, experience, contract, level, text, salary."""
    open_view(page, "/settings")
    page.add_style_tag(content=".sticky-bar { display: none !important }")
    page.get_by_role("button", name="Conditions").nth(2).click()
    settle(page)
    card = page.locator("li", has=page.get_by_role("button", name="Conditions", expanded=True)).last
    card.scroll_into_view_if_needed()
    card.screenshot(path=out)


def categories(page: Page, out: Path) -> None:
    """The job categories dropdown: categories as header checkboxes, subcategories below, counts, chosen chips."""
    open_view(page, "/offers/active?cv=best&categories=data,backend.python")
    page.evaluate("window.scrollTo(0, 0)")
    page.get_by_role("navigation", name="Job categories").get_by_role("combobox", name="Job categories").click()
    settle(page)
    page.screenshot(path=out, clip={"x": 0, "y": 0, "width": 1280, "height": 760})


def skills_filter(page: Page, out: Path) -> None:
    open_view(page, f"/offers/active?skills={quote(SKILLS)}&min_skills=3")
    toggle_filters(page)
    scroll_to(page, page.get_by_role("group", name="Skills"))
    _viewport(page, out)
    toggle_filters(page)


def missing_skills(page: Page, out: Path) -> None:
    open_view(page, "/offers/active?cv=best")
    scroll_to(page, _list(page))
    page.locator("article", has_text="Missing:").first.locator("[data-slot=tooltip-trigger]").first.hover()
    settle(page, 700)
    _viewport(page, out)


def sections(page: Page, out: Path) -> None:
    open_view(page, "/offers/active")
    page.get_by_role("navigation", name="My sections").get_by_role("button", name=re.compile("Remote shortlist")).click()
    settle(page)
    page.get_by_label("Select offer").first.click()
    scroll_to(page, page.get_by_role("navigation", name="My sections"))
    _viewport(page, out)


def cv_job_titles(page: Page, out: Path) -> None:
    open_view(page, "/cv")
    page.get_by_label("Choose job titles…").first.click()
    settle(page)
    _viewport(page, out)


def phone_list(page: Page, out: Path) -> None:
    open_view(page, "/offers/active?cv=best")
    _viewport(page, out)


def phone_menu(page: Page, out: Path) -> None:
    open_view(page, "/offers/active")
    page.get_by_role("button", name="Open menu").click()
    settle(page)
    _viewport(page, out)


def phone_filters(page: Page, out: Path) -> None:
    open_view(page, "/offers/active")
    toggle_filters(page)
    scroll_to(page, page.get_by_role("group", name="Job boards"), offset=120)
    _viewport(page, out)
    toggle_filters(page)


def offer_card(page: Page, out: Path) -> None:
    open_view(page, "/offers/active?cv=best")
    page.locator("article", has_text="Missing:").first.screenshot(path=out)


def _phone_opened(button: str) -> Shot:
    def shot(page: Page, out: Path) -> None:
        open_view(page, "/offers/active")
        page.get_by_role("button", name=re.compile(f"^{button}")).click()
        settle(page)
        _viewport(page, out)
    return shot


#: screenshots of the login pages (no account in the browser)
LOGGED_OUT: dict[str, Shot] = {"01-register.png": register, "02-login.png": login}

DESKTOP: dict[str, Shot] = {
    "03-offers.png": _list_of("/offers/active?cv=best"),
    "04-filters.png": filters,
    "05-one-card-per-offer.png": one_card,
    "06-check-tab.png": check_tab,
    "07-starred.png": _list_of("/offers/starred?cv=best"),
    "08-interesting.png": _list_of("/offers/interesting?cv=best"),
    "09-remote.png": _list_of("/offers/remote?cv=best"),
    "10-bulk-actions.png": bulk,
    "11-applied.png": _list_of("/offers/applied"),
    "12-history.png": history,
    "13-interview.png": interview_date,
    "14-interview-reminder.png": _list_of("/offers/interview"),
    "15-statistics.png": statistics,
    "16-market.png": market,
    "17-settings-rules.png": rules,
    "21-skills-filter.png": skills_filter,
    "22-missing-skills.png": missing_skills,
    "23-sections.png": sections,
    "24-cv-job-titles.png": cv_job_titles,
    "25-expired.png": expired,
    "27-header-admin.png": header,
    "26-rule-conditions.png": rule_conditions,
    "28-categories.png": categories,
    "31-offer-card.png": offer_card,
}

PHONE: dict[str, Shot] = {"18-mobile.png": phone_list, "19-mobile-menu.png": phone_menu,
                          "20-mobile-filters.png": phone_filters,
                          "29-mobile-list-actions.png": _phone_opened("List actions"),
                          "30-mobile-views-sections.png": _phone_opened("Views, categories, sections")}
