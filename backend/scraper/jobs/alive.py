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
    return bool(response.history) and _redirected_away(source, url, final_url)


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


def _flags(plain_text: str, phrases: list[str]) -> list[str]:
    return [phrase for phrase in phrases if db.text_has(plain_text, phrase)]


def _ok_result(text: str, final_url: str, phrases: list[str]) -> dict:
    plain_text = _plain_text(text, keep_json=True)
    result = make_result("ok", "")
    result["text"] = readable_text(text)
    result["req_years"] = skills.required_years(plain_text)
    result["skills"] = skills.extract(plain_text)[:MAX_SKILLS]
    result["flags"] = _flags(plain_text, phrases)
    result["company_url"] = find_employer_url(text, final_url)
    result["english"] = english.detect(plain_text)
    result["employment"] = employment.detect(plain_text)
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


def _link_text(link) -> str:
    return " ".join([link.get_text(" ", strip=True), link.get("title") or "", link.get("aria-label") or ""])


def _find_employer_url_in_links(html: str, board_domain: str) -> str:
    try:
        soup = BeautifulSoup(html, "html.parser")
    except Exception:
        return ""
    for link in soup.find_all("a", href=True):
        if _APPLY_TEXT.search(_link_text(link)) and _is_employer_url(link["href"], board_domain):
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


def is_text_to_save(offer: dict, res: dict) -> bool:
    """A live offer someone applied to whose page text is not saved yet."""
    return is_ok(res) and is_text_kept(offer) and not has_saved_text(offer)


def save_result(offer: dict, res: dict) -> None:
    """Writes the check result (and the page text of offers we keep) to the database."""
    flags = res.get("flags") if is_ok(res) else None
    db.save_alive(offer["uid"], res["state"], res.get("note", ""), res.get("req_years"), res.get("skills"),
                  flags, res.get("company_url", ""), res.get("english"), res.get("employment"))
    if is_text_to_save(offer, res):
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


def _pause_before(index: int, min_pause: float, max_pause: float) -> None:
    """A pause between requests to one board (none before the first)."""
    if index > 0:
        time.sleep(random.uniform(min_pause, max_pause))


def _blocked_in_row(res: dict, blocked_so_far: int) -> int:
    return blocked_so_far + 1 if is_blocked(res) else 0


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
        _pause_before(index, min_pause, max_pause)

        res = check_one(session, offer["source"], offer["url"], settings["markers"], settings["phrases"])
        save_result(offer, res)
        counter.add(res)

        if is_dead(res):
            log(f"  ✕ {offer['title'][:60]} – {res['note']}")

        blocked_in_row = _blocked_in_row(res, blocked_in_row)
        if blocked_in_row >= MAX_BLOCKED_IN_ROW:
            log(f"  {host}: blocked {MAX_BLOCKED_IN_ROW} times in a row – the rest will be checked next time")
            return


def _check_settings(cfg: dict, alive_config: dict) -> dict:
    return {
        "delay": tuple(alive_config.get("delay_seconds", (1.0, 2.5))),
        "markers": alive_config.get("expired_markers") or [],
        "phrases": (cfg.get("blacklist") or {}).get("phrases") or [],
    }


def _check_hosts(by_host: dict[str, list[dict]], settings: dict, counter: _Counter,
                 log: Callable[[str], None], should_stop: Callable[[], bool]) -> None:
    """Every board in its own thread."""
    with ThreadPoolExecutor(max_workers=min(MAX_THREADS, len(by_host))) as executor:
        futures = [executor.submit(_check_host, host, host_offers, settings, counter, log, should_stop)
                   for host, host_offers in by_host.items()]
        for future in futures:
            try:
                future.result()
            except Exception as error:  # an error in one site does not stop the rest
                log(f"  check error: {error}")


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

    settings = _check_settings(cfg, alive_config)
    by_host = group_by_host(offers)
    counter = _Counter(len(offers), progress)

    log(f"Online check: checking {len(offers)} offers on {len(by_host)} sites…")
    if progress:
        progress(0, len(offers))

    _check_hosts(by_host, settings, counter, log, should_stop)

    stats = counter.stats
    log(f"Online check: checked {stats['checked']}, expired {stats['dead']}, could not check {stats['unknown']}")
    return stats
