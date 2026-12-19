"""Checking whether an offer is still listed on the job board (done in Python – no CORS or browser blocks).

For every URL: a plain GET following redirects.
  404 / 410                                  -> dead  ("removed from the job board")
  redirect to the offer list / home page     -> dead  ("redirect to the list")
  200 + text like "oferta wygasła"           -> dead
  (a dead offer leaves every account's starred / interesting lists: storage/db_watch.release_gone)
  200                                        -> ok    (+ as a bonus: required years and technologies from the content)
  403 / 429 / verification screen / no network -> unknown (we will try next time)

Each job board is checked in a separate thread, but within a board requests go one by one
with a pause – so we do not overload the sites or get blocked.
"""
from __future__ import annotations

import random
import re
import threading
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from typing import Callable
from urllib.parse import urlparse

import requests
from bs4 import BeautifulSoup

from scraper.storage import cache, db, db_watch
from scraper.parsing import employment, english, skills
from scraper.parsing.textutil import canonical_url
from scraper.web.net import BASE_HEADERS, looks_like_challenge

#: what the URL of a SINGLE offer looks like on a given board (redirect elsewhere = offer taken down)
OFFER_URL = {
    "justjoin": r"/job-offer/",
    "nofluffjobs": r"/job/",
    "pracuj": r",oferta,\d+",
    "theprotocol": r"/szczegoly/praca/",
    "olx": r"/oferta/",
    "linkedin": r"/jobs/view/",
    "remotive": r"/remote-jobs/",
    "solidjobs": r"/offer/",
    "cbop": r"/szczegoly-oferty/",
    "pracapl": r"_\d{5,}\.html",
    "infopraca": r"/praca/[^/]+/[^/]+/\d+",
    "aplikuj": r"/oferta/\d+/",
    "jooble": r"/desc/",
    "gowork": r"/oferta/[^/]+,[A-Za-z0-9]+",
}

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

# slower pace for boards that rate-limit quickly
HOST_DELAY = {"www.linkedin.com": (4.0, 7.0), "pl.linkedin.com": (4.0, 7.0), "linkedin.com": (4.0, 7.0)}

MAX_HTML_CHARS = 600_000
MAX_PLAIN_TEXT_CHARS = 300_000
MAX_SKILLS = 40
MAX_BLOCKED_IN_ROW = 5
MAX_THREADS = 8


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
    """Someone applied to the offer (db.offers_to_check fills keep_text) – its page text is worth keeping."""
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
    visible_text = _plain_text(text, keep_json=False).lower()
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


def check_one(session: requests.Session, source: str, url: str, extra_markers: list[str] | None = None,
              phrases: list[str] | None = None) -> dict:
    """Returns {'state': ok|dead|unknown, 'note': str, 'req_years': float|None, 'skills': [...],
    'flags': [excluding phrases from the content], 'company_url': link to apply at the employer or '',
    'english': required English level a / b / c or '' (scraper/parsing/english.py),
    'employment': working time named on the page, e.g. ['full'] (scraper/parsing/employment.py)}"""
    extra_markers = extra_markers or []
    phrases = phrases or []

    try:
        response = session.get(url, timeout=20, allow_redirects=True)
    except requests.exceptions.Timeout:
        return make_result("unknown", "no answer in time")
    except requests.exceptions.RequestException as error:
        return make_result("unknown", f"no connection ({type(error).__name__})")

    status_code = response.status_code
    if is_missing(status_code):
        return make_result("dead", f"HTTP {status_code} – offer removed from the job board")
    if is_refused(status_code):
        return make_result("unknown", f"HTTP {status_code} – the job board refused, will try later")
    if is_error_status(status_code):
        return make_result("unknown", f"HTTP {status_code}")

    final_url = response.url or url
    was_redirected = bool(response.history)
    if was_redirected and _redirected_away(source, url, final_url):
        return make_result("dead", f"redirect to {urlparse(final_url).path or '/'} – offer taken down")

    content_type = response.headers.get("content-type", "")
    text = ""
    if is_text_response(content_type):
        text = response.text[:MAX_HTML_CHARS]

    if text and looks_like_challenge(text):
        return make_result("unknown", "anti-bot verification screen")

    marker = find_expired_marker(text, extra_markers)
    if marker:
        return make_result("dead", f'the page says: "{marker.strip(chr(34))}"')

    plain_text = _plain_text(text, keep_json=True)
    result = make_result("ok", "")
    result["text"] = readable_text(text)
    result["req_years"] = skills.required_years(plain_text)
    result["skills"] = skills.extract(plain_text)[:MAX_SKILLS]
    result["flags"] = [phrase for phrase in phrases if db.text_has(plain_text, phrase)]
    result["company_url"] = find_employer_url(text, final_url)
    result["english"] = english.detect(plain_text)
    result["employment"] = employment.detect(plain_text)
    return result


# ---------------------------------------------------------------------------
# The employer's apply link
# ---------------------------------------------------------------------------

#: text of the link / button leading to applying on the employer's site
_APPLY_TEXT = re.compile(
    r"aplikuj (na stronie|u|w serwisie|przez stron\w*) (pracodawc\w*|firmy|rekrutera)|"
    r"przejd\w* (na|do) stron\w* (pracodawc\w*|firmy)|stron\w* pracodawcy|"
    r"apply on (the )?(company|employer)\S*( site| website| page)?|apply (on|at) company|external apply", re.I)
#: JSON keys holding an external application form URL
_APPLY_JSON = re.compile(r'"(?:applyUrl|applicationUrl|externalApplyUrl|applyLink|externalUrl|apply_url|'
                         r'application_url|redirectUrl)"\s*:\s*"(https?:[^"]{8,500})"', re.I)
#: these are not treated as the employer's site
_NOT_EMPLOYER_HOSTS = ("facebook.com", "twitter.com", "x.com", "linkedin.com", "instagram.com", "youtube.com",
                       "google.com", "apple.com", "goo.gl", "bit.ly")

MAX_URL_LENGTH = 1000


def _unescape_json_url(url: str) -> str:
    return url.replace(r"/", "/").replace(r"\/", "/").replace(r"&", "&")


def _host_of(url: str) -> str:
    return urlparse(url).netloc.lower().split(":")[0]


def _is_social_host(host: str) -> bool:
    for blocked in _NOT_EMPLOYER_HOSTS:
        if host == blocked or host.endswith("." + blocked):
            return True
    return False


def _is_employer_url(url: str, board_domain: str) -> bool:
    """A link to some other site than the job board itself (and not to a social network)."""
    host = _host_of(url)
    if not url.startswith("http"):
        return False
    if not host:
        return False
    if host.endswith(board_domain):
        return False
    return not _is_social_host(host)


def _find_employer_url_in_json(html: str, board_domain: str) -> str:
    for match in _APPLY_JSON.finditer(html):
        url = _unescape_json_url(match.group(1))
        if _is_employer_url(url, board_domain):
            return url[:MAX_URL_LENGTH]
    return ""


def _find_employer_url_in_links(html: str, board_domain: str) -> str:
    try:
        soup = BeautifulSoup(html, "html.parser")
    except Exception:
        return ""
    for link in soup.find_all("a", href=True):
        link_text = " ".join([link.get_text(" ", strip=True), link.get("title") or "", link.get("aria-label") or ""])
        if _APPLY_TEXT.search(link_text) and _is_employer_url(link["href"], board_domain):
            return link["href"][:MAX_URL_LENGTH]
    return ""


def find_employer_url(html: str, page_url: str) -> str:
    """"Apply on the employer's site" link (a domain other than the board) or ''."""
    if not html:
        return ""
    board_domain = ".".join(urlparse(page_url).netloc.split(".")[-2:])
    url = _find_employer_url_in_json(html, board_domain)
    if url:
        return url
    return _find_employer_url_in_links(html, board_domain)


# ---------------------------------------------------------------------------
# Redirects and page text
# ---------------------------------------------------------------------------

def _main_domain(netloc: str) -> list[str]:
    return netloc.split(".")[-2:]


def _path_depth(url: str) -> int:
    return urlparse(url).path.strip("/").count("/")


def _redirected_away(source: str, start: str, final: str) -> bool:
    if canonical_url(start) == canonical_url(final):
        return False

    start_netloc = urlparse(start).netloc
    final_netloc = urlparse(final).netloc
    has_both_hosts = bool(start_netloc) and bool(final_netloc)
    if has_both_hosts and _main_domain(final_netloc) != _main_domain(start_netloc):
        return True  # completely different domain

    offer_pattern = OFFER_URL.get(source)
    if offer_pattern:
        return not re.search(offer_pattern, final)  # we ended up outside the offer URL (list, search, home page)
    return _path_depth(final) < _path_depth(start)  # "shallower" URL = list


def readable_text(html: str) -> str:
    """Visible text of the offer page with line breaks kept (saved for applied offers) – no menus or scripts."""
    if not html:
        return ""
    try:
        soup = BeautifulSoup(html, "html.parser")
        for tag in soup(["script", "style", "noscript", "svg", "nav", "header", "footer", "form", "button"]):
            tag.decompose()
        text = soup.get_text("\n")
    except Exception:
        text = re.sub(r"<[^>]+>", "\n", html)

    lines = []
    for line in text.splitlines():
        clean_line = re.sub(r"[ \t\xa0]+", " ", line).strip()
        if clean_line:
            lines.append(clean_line)
    return "\n".join(lines)


def _is_json_script(tag) -> bool:
    """__NEXT_DATA__ etc. often contains the full offer description – it is kept for content analysis."""
    if tag.name != "script":
        return False
    return "json" in (tag.get("type") or "") or tag.get("id") == "__NEXT_DATA__"


def _plain_text(html: str, keep_json: bool = True) -> str:
    if not html:
        return ""
    try:
        soup = BeautifulSoup(html, "html.parser")
        for tag in soup(["script", "style", "noscript", "svg"]):
            if keep_json and _is_json_script(tag):
                continue
            tag.decompose()
        text = soup.get_text(" ")
    except Exception:
        text = re.sub(r"<[^>]+>", " ", html)
    text = text.replace("\\n", " ").replace("\\u0026", "&")
    return re.sub(r"\s+", " ", text)[:MAX_PLAIN_TEXT_CHARS]


# ---------------------------------------------------------------------------
# The whole run
# ---------------------------------------------------------------------------

def group_by_host(offers: list[dict]) -> dict[str, list[dict]]:
    by_host: dict[str, list[dict]] = defaultdict(list)
    for offer in offers:
        host = urlparse(offer["url"]).netloc
        by_host[host].append(offer)
    return by_host


def save_result(offer: dict, res: dict) -> None:
    """Writes the check result (and the page text of offers we keep) to the database."""
    flags = res.get("flags") if is_ok(res) else None
    db.save_alive(offer["uid"], res["state"], res.get("note", ""), res.get("req_years"), res.get("skills"),
                  flags, res.get("company_url", ""), res.get("english"), res.get("employment"))
    if is_ok(res) and is_text_kept(offer) and not has_saved_text(offer):
        db.save_page_text(offer["uid"], res.get("text", ""))
    if is_dead(res):
        cache.get().mark_expired([offer["url"]])
        db_watch.release_gone(offer["uid"])  # a gone offer leaves the starred / interesting lists
    if is_ok(res):
        cache.get().forget_expired(offer["url"])


class _Counter:
    """Statistics of one run, safe to update from several threads."""

    def __init__(self, total: int, progress: Callable[[int, int], None] | None):
        self.stats = {"checked": 0, "ok": 0, "dead": 0, "unknown": 0}
        self.total = total
        self.progress = progress
        self.lock = threading.Lock()

    def add(self, res: dict) -> None:
        with self.lock:
            self.stats["checked"] += 1
            self.stats[res["state"]] += 1
            if self.progress:
                self.progress(self.stats["checked"], self.total)


def _check_host(host: str, offers: list[dict], settings: dict, counter: _Counter,
                log: Callable[[str], None], should_stop: Callable[[], bool]) -> None:
    """Checks the offers of one job board one by one, with pauses."""
    session = requests.Session()
    session.headers.update(BASE_HEADERS)
    min_pause, max_pause = HOST_DELAY.get(host, settings["delay"])
    blocked_in_row = 0

    for index, offer in enumerate(offers):
        if should_stop():
            return
        if index > 0:
            time.sleep(random.uniform(min_pause, max_pause))

        res = check_one(session, offer["source"], offer["url"], settings["markers"], settings["phrases"])
        save_result(offer, res)
        counter.add(res)

        if is_dead(res):
            log(f"  ✕ {offer['title'][:60]} – {res['note']}")

        if is_blocked(res):
            blocked_in_row += 1
        else:
            blocked_in_row = 0
        if blocked_in_row >= MAX_BLOCKED_IN_ROW:
            log(f"  {host}: blocked {MAX_BLOCKED_IN_ROW} times in a row – the rest will be checked next time")
            return


def run_check(cfg: dict, log: Callable[[str], None], should_stop: Callable[[], bool],
              uids: list[str] | None = None, progress: Callable[[int, int], None] | None = None) -> dict:
    """Checks offers not checked for a long time (or specific uids). Returns statistics."""
    alive_config = cfg.get("alive_check") or {}
    hours = float(alive_config.get("hours", 24))
    max_per_run = int(alive_config.get("max_per_run", 400))
    offers = db.offers_to_check(hours, max_per_run, uids)

    if not offers:
        log("Online check: nothing to check (everything was checked recently)")
        return {"checked": 0, "ok": 0, "dead": 0, "unknown": 0}

    settings = {
        "delay": tuple(alive_config.get("delay_seconds", (1.0, 2.5))),
        "markers": alive_config.get("expired_markers") or [],
        "phrases": (cfg.get("blacklist") or {}).get("phrases") or [],
    }
    by_host = group_by_host(offers)
    counter = _Counter(len(offers), progress)

    log(f"Online check: checking {len(offers)} offers on {len(by_host)} sites…")
    if progress:
        progress(0, len(offers))

    with ThreadPoolExecutor(max_workers=min(MAX_THREADS, len(by_host))) as executor:
        futures = []
        for host, host_offers in by_host.items():
            futures.append(executor.submit(_check_host, host, host_offers, settings, counter, log, should_stop))
        for future in futures:
            try:
                future.result()
            except Exception as error:  # an error in one site does not stop the rest
                log(f"  check error: {error}")

    stats = counter.stats
    log(f"Online check: checked {stats['checked']}, expired {stats['dead']}, could not check {stats['unknown']}")
    return stats
