"""What the Google integration does on its own: after a fetch, and when an offer's interview date changes."""
from __future__ import annotations

from typing import Callable

from scraper.common.predicates import is_none
from scraper.google import api_client, calendar, google_settings, invite_scan, top_offers
from scraper.google.api_client import GoogleApi
from scraper.google.oauth import GoogleError
from scraper.jobs import notify
from scraper.storage import db, db_state, db_suggestions

Log = Callable[[str], None]


def panel_url(cfg: dict) -> str:
    """The panel address for links in e-mails – the one set for notifications."""
    return notify.normalize(cfg.get("notify"))["panel_url"]


def _guarded(name: str, step: Callable[[], dict], log: Log) -> dict:
    try:
        return step()
    except GoogleError as e:
        log(f"Google: {name} – {e}")
        return {"error": str(e)}


def after_fetch(cfg: dict, user_id: int, log: Log, api: GoogleApi | None = None) -> dict:
    """The top-offers e-mail and reading invitations – each when turned on; a failure of one does not stop the other."""
    settings = google_settings.normalize(cfg.get("google"))
    if not api_client.is_connected(user_id):
        return {}
    api = api or GoogleApi(user_id)
    done: dict = {}
    if settings["top_offers"]:
        done["top_offers"] = _guarded("top offers e-mail", lambda: top_offers.after_fetch(
            api, cfg, settings["top_count"], panel_url(cfg), log), log)
    if settings["scan_inbox"]:
        done["scan"] = _guarded("reading Gmail", lambda: invite_scan.scan(
            api, settings["scan_days"], settings["time_zone"], log), log)
    return done


def is_calendar_on(settings: dict, user_id: int) -> bool:
    return settings["calendar"] and api_client.is_connected(user_id)


def sync_interview(cfg: dict, user_id: int, uid: str, api: GoogleApi | None = None) -> dict | None:
    """After the interview date changed: {"calendar": "created" | "updated" | "removed"}, {"calendar_error"} or None when
    the calendar is off. Never raises – the date is saved in the panel either way."""
    settings = google_settings.normalize(cfg.get("google"))
    offer = db.get_offer(user_id, uid)
    if is_none(offer) or not is_calendar_on(settings, user_id):
        return None
    try:
        return {"calendar": calendar.sync_interview(api or GoogleApi(user_id), offer, settings["time_zone"])}
    except GoogleError as e:
        return {"calendar_error": f"Google Calendar: {e}"}


def accept_suggestion(cfg: dict, user_id: int, suggestion: dict, interview_at: str,
                      api: GoogleApi | None = None) -> dict | None:
    """The user confirmed (or corrected) a suggested interview: the offer gets the date and the status "interview"."""
    db_state.update_offer(user_id, suggestion["uid"], interview_at=interview_at, status="interview")
    db_suggestions.decide(user_id, suggestion["id"], db_suggestions.ACCEPTED)
    return sync_interview(cfg, user_id, suggestion["uid"], api)
