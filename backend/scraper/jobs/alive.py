"""Checking whether an offer is still listed on the job board (done in Python – no CORS or browser blocks).

For every URL: a plain GET following redirects.
  404 / 410                                  -> dead  ("removed from the job board")
  redirect to the offer list / home page     -> dead  ("redirect to the list")
  200 + text like "oferta wygasła"           -> dead
  (a dead offer leaves every account's starred / interesting lists: storage/db_watch.release_gone)
  200                                        -> ok    (+ as a bonus: required years and technologies from the content)
  403 / 429 / verification screen / no network -> unknown (we will try next time)

The whole run (each job board in its own thread) is in alive_run.py, reading the page in alive_page.py and the
employer's apply link in employer_link.py.
"""
from __future__ import annotations

import re
from urllib.parse import urlparse

import requests

from scraper.jobs.alive_page import plain_text, readable_text, redirected_away
from scraper.jobs.employer_link import find_employer_url
from scraper.storage import db
from scraper.parsing import employment, english, skills
from scraper.web.net import looks_like_challenge

EXPIRED_MARKERS = [
    "oferta wygasła", "ogłoszenie wygasło", "oferta jest nieaktualna", "oferta nieaktualna",
    "ogłoszenie nieaktualne", "ogłoszenie jest nieaktualne", "ogłoszenie archiwalne", "oferta archiwalna",
    "rekrutacja została zakończona", "rekrutacja jest zakończona", "rekrutacja zakończona",
    "ta oferta nie jest już aktywna", "oferta nie jest już dostępna", "to ogłoszenie nie jest już dostępne",
    "ogłoszenie zostało zakończone", "ogłoszenie nie jest już aktywne", "nie przyjmuje już aplikacji",
    "nie przyjmujemy już aplikacji", "this offer has expired", "this offer is no longer available",
    "this job offer has expired", "this job offer is no longer active", "this job is no longer available",
    "this job has expired", "no longer accepting applications", "job offer expired", "offer expired",
    '"expired":true', '"isexpired":true', '"offerexpired":true',
]

MAX_HTML_CHARS = 600_000
MAX_SKILLS = 40


# ---------------------------------------------------------------------------
# Small yes/no questions used in conditions
# ---------------------------------------------------------------------------

def is_missing(status_code: int) -> bool:
    return status_code in (404, 410)


def is_refused(status_code: int) -> bool:
    return status_code in (401, 403, 429) or status_code >= 500


def is_error_status(status_code: int) -> bool:
    return status_code >= 400


def is_text_response(content_type: str) -> bool:
    return "html" in content_type or "json" in content_type or content_type == ""


def is_json_marker(marker: str) -> bool:
    return marker.startswith('"')


def is_text_kept(o: dict) -> bool:
    """Someone applied to the offer (db_checks.offers_to_check fills keep_text) – its page text is worth keeping."""
    return bool(o.get("keep_text"))


def has_saved_text(o: dict) -> bool:
    return bool(o.get("page_text_at"))


def is_ok(res: dict) -> bool:
    return res["state"] == "ok"


def is_dead(res: dict) -> bool:
    return res["state"] == "dead"


def is_unknown(res: dict) -> bool:
    return res["state"] == "unknown"


def is_blocked(res: dict) -> bool:
    """The board answered with a 4xx error (probably it blocks us)."""
    return is_unknown(res) and "HTTP 4" in res.get("note", "")


# ---------------------------------------------------------------------------
# Checking one offer
# ---------------------------------------------------------------------------

def make_result(state: str, note: str) -> dict:
    return {"state": state, "note": note}


def find_expired_marker(text: str, extra_markers: list[str]) -> str:
    """Returns the first "offer expired" phrase found on the page, or '' when there is none."""
    # We search texts only in the VISIBLE content (no scripts) – Next.js apps carry translations
    # like "Oferta wygasła" on every page. JSON markers ("expired":true) – in the raw source.
    visible_text = plain_text(text, keep_json=False).lower()
    raw_text = re.sub(r"\s+", "", text.lower())
    all_markers = EXPIRED_MARKERS + [marker.lower() for marker in extra_markers]

    for marker in all_markers:
        if not marker:
            continue
        if is_json_marker(marker):
            found = marker in raw_text
        else:
            found = marker in visible_text
        if found:
            return marker
    return ""


#: (check of the HTTP status, state, note) – the first match decides
_STATUS_PROBLEMS = (
    (is_missing, "dead", "HTTP {} – offer removed from the job board"),
    (is_refused, "unknown", "HTTP {} – the job board refused, will try later"),
    (is_error_status, "unknown", "HTTP {}"),
)


def _get(session: requests.Session, url: str) -> tuple[requests.Response | None, dict | None]:
    """(response, None), or (None, an "unknown" result) when the board did not answer."""
    try:
        return session.get(url, timeout=20, allow_redirects=True), None
    except requests.exceptions.Timeout:
        return None, make_result("unknown", "no answer in time")
    except requests.exceptions.RequestException as error:
        return None, make_result("unknown", f"no connection ({type(error).__name__})")


def _status_problem(status_code: int) -> dict | None:
    for is_problem, state, note in _STATUS_PROBLEMS:
        if is_problem(status_code):
            return make_result(state, note.format(status_code))
    return None


def is_redirected_away(response: requests.Response, source: str, url: str, final_url: str) -> bool:
    return bool(response.history) and redirected_away(source, url, final_url)


def _redirect_problem(response: requests.Response, source: str, url: str, final_url: str) -> dict | None:
    if is_redirected_away(response, source, url, final_url):
        return make_result("dead", f"redirect to {urlparse(final_url).path or '/'} – offer taken down")
    return None


def is_challenge(text: str) -> bool:
    return bool(text) and looks_like_challenge(text)


def _content_problem(text: str, extra_markers: list[str]) -> dict | None:
    if is_challenge(text):
        return make_result("unknown", "anti-bot verification screen")
    marker = find_expired_marker(text, extra_markers)
    if marker:
        return make_result("dead", f'the page says: "{marker.strip(chr(34))}"')
    return None


def _problem(response: requests.Response, source: str, url: str, final_url: str, text: str,
             extra_markers: list[str]) -> dict | None:
    """Why the offer is dead or could not be checked – None when the page looks like a live offer."""
    return (_status_problem(response.status_code)
            or _redirect_problem(response, source, url, final_url)
            or _content_problem(text, extra_markers))


def _page_text(response: requests.Response) -> str:
    content_type = response.headers.get("content-type", "")
    return response.text[:MAX_HTML_CHARS] if is_text_response(content_type) else ""


def _flags(content: str, phrases: list[str]) -> list[str]:
    return [phrase for phrase in phrases if db.text_has(content, phrase)]


def _ok_result(text: str, final_url: str, phrases: list[str]) -> dict:
    content = plain_text(text, keep_json=True)
    result = make_result("ok", "")
    result["text"] = readable_text(text)
    result["req_years"] = skills.required_years(content)
    result["skills"] = skills.extract(content)[:MAX_SKILLS]
    result["flags"] = _flags(content, phrases)
    result["company_url"] = find_employer_url(text, final_url)
    result["english"] = english.detect(content)
    result["employment"] = employment.detect(content)
    return result


def check_one(session: requests.Session, source: str, url: str, extra_markers: list[str] | None = None,
              phrases: list[str] | None = None) -> dict:
    """Returns {'state': ok|dead|unknown, 'note': str, 'req_years': float|None, 'skills': [...],
    'flags': [excluding phrases from the content], 'company_url': link to apply at the employer or '',
    'english': required English level a / b / c or '' (scraper/parsing/english.py),
    'employment': working time named on the page, e.g. ['full'] (scraper/parsing/employment.py)}"""
    response, failure = _get(session, url)
    if failure:
        return failure
    final_url = response.url or url
    text = _page_text(response)
    problem = _problem(response, source, url, final_url, text, extra_markers or [])
    return problem or _ok_result(text, final_url, phrases or [])
