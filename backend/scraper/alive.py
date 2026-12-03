"""Checking whether an offer is still listed on the job board (done in Python – no CORS or browser blocks).

For every URL: a plain GET following redirects.
  404 / 410                                  -> dead  ("usunięta z portalu")
  redirect to the offer list / home page     -> dead  ("przekierowanie na listę")
  200 + text like "oferta wygasła"           -> dead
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

from . import db, english, skills
from .textutil import canonical_url
from .net import BASE_HEADERS, looks_like_challenge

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


def check_one(session: requests.Session, source: str, url: str, extra_markers: list[str] | None = None,
              phrases: list[str] | None = None) -> dict:
    """Returns {'state': ok|dead|unknown, 'note': str, 'req_years': float|None, 'skills': [...],
    'flags': [excluding phrases from the content], 'company_url': link to apply at the employer or '',
    'english': required English level a / b / c or '' (scraper/english.py)}"""
    try:
        r = session.get(url, timeout=20, allow_redirects=True)
    except requests.exceptions.Timeout:
        return {"state": "unknown", "note": "no answer in time"}
    except requests.exceptions.RequestException as e:
        return {"state": "unknown", "note": f"no connection ({type(e).__name__})"}

    code = r.status_code
    if code in (404, 410):
        return {"state": "dead", "note": f"HTTP {code} – offer removed from the job board"}
    if code in (401, 403, 429) or code >= 500:
        return {"state": "unknown", "note": f"HTTP {code} – the job board refused, will try later"}
    if code >= 400:
        return {"state": "unknown", "note": f"HTTP {code}"}

    final = r.url or url
    if r.history and _redirected_away(source, url, final):
        return {"state": "dead", "note": f"redirect to {urlparse(final).path or '/'} – offer taken down"}

    ctype = r.headers.get("content-type", "")
    text = r.text[:600_000] if ("html" in ctype or "json" in ctype or not ctype) else ""
    if text and looks_like_challenge(text):
        return {"state": "unknown", "note": "anti-bot verification screen"}
    # We search texts only in the VISIBLE content (no scripts) – Next.js apps carry translations
    # like "Oferta wygasła" on every page. JSON markers ("expired":true) – in the raw source.
    visible = _plain_text(text, keep_json=False).lower()
    raw = re.sub(r"\s+", "", text.lower())
    for m in [*EXPIRED_MARKERS, *(x.lower() for x in extra_markers or [])]:
        hit = (m in raw) if m.startswith('"') else (m and m in visible)
        if hit:
            return {"state": "dead", "note": f"the page says: \"{m.strip(chr(34))}\""}

    plain = _plain_text(text, keep_json=True)
    return {"state": "ok", "note": "", "text": readable_text(text), "req_years": skills.required_years(plain),
            "skills": skills.extract(plain)[:40],
            "flags": [p for p in phrases or [] if db.text_has(plain, p)],
            "company_url": find_employer_url(text, final), "english": english.detect(plain)}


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


def _unescape_json_url(u: str) -> str:
    return u.replace(r"/", "/").replace(r"\/", "/").replace(r"&", "&")


def find_employer_url(html: str, page_url: str) -> str:
    """"Apply on the employer's site" link (a domain other than the board) or ''."""
    if not html:
        return ""
    portal = ".".join(urlparse(page_url).netloc.split(".")[-2:])

    def ok(u: str) -> bool:
        host = urlparse(u).netloc.lower().split(":")[0]
        return (u.startswith("http") and bool(host) and not host.endswith(portal)
                and not any(host == h or host.endswith("." + h) for h in _NOT_EMPLOYER_HOSTS))

    for m in _APPLY_JSON.finditer(html):
        u = _unescape_json_url(m.group(1))
        if ok(u):
            return u[:1000]
    try:
        from bs4 import BeautifulSoup
        for a in BeautifulSoup(html, "html.parser").find_all("a", href=True):
            label = " ".join([a.get_text(" ", strip=True), a.get("title") or "", a.get("aria-label") or ""])
            if _APPLY_TEXT.search(label) and ok(a["href"]):
                return a["href"][:1000]
    except Exception:
        pass
    return ""


def _redirected_away(source: str, start: str, final: str) -> bool:
    if canonical_url(start) == canonical_url(final):
        return False
    a, b = urlparse(start), urlparse(final)
    if b.netloc and a.netloc and b.netloc.split(".")[-2:] != a.netloc.split(".")[-2:]:
        return True                       # completely different domain
    pat = OFFER_URL.get(source)
    if pat:
        return not re.search(pat, final)  # we ended up outside the offer URL (list, search, home page)
    return b.path.strip("/").count("/") < a.path.strip("/").count("/")   # "shallower" URL = list


def readable_text(html: str) -> str:
    """Visible text of the offer page with line breaks kept (saved for applied offers) – no menus or scripts."""
    if not html:
        return ""
    try:
        from bs4 import BeautifulSoup
        soup = BeautifulSoup(html, "html.parser")
        for t in soup(["script", "style", "noscript", "svg", "nav", "header", "footer", "form", "button"]):
            t.decompose()
        txt = soup.get_text("\n")
    except Exception:
        txt = re.sub(r"<[^>]+>", "\n", html)
    lines = (re.sub(r"[ \t\xa0]+", " ", line).strip() for line in txt.splitlines())
    return "\n".join(line for line in lines if line)


def is_text_kept(o: dict) -> bool:
    return o.get("status") in db.KEEP_TEXT_STATUSES


def has_saved_text(o: dict) -> bool:
    return bool(o.get("page_text_at"))


def is_ok(res: dict) -> bool:
    return res["state"] == "ok"


def _plain_text(html: str, keep_json: bool = True) -> str:
    if not html:
        return ""
    try:
        from bs4 import BeautifulSoup
        soup = BeautifulSoup(html, "html.parser")
        for t in soup(["script", "style", "noscript", "svg"]):
            # __NEXT_DATA__ etc. often contains the full offer description – keep it for content analysis
            if keep_json and t.name == "script" and ("json" in (t.get("type") or "") or t.get("id") == "__NEXT_DATA__"):
                continue
            t.decompose()
        txt = soup.get_text(" ")
    except Exception:
        txt = re.sub(r"<[^>]+>", " ", html)
    txt = txt.replace("\\n", " ").replace("\\u0026", "&")
    return re.sub(r"\s+", " ", txt)[:300_000]


def run_check(cfg: dict, log: Callable[[str], None], should_stop: Callable[[], bool],
              uids: list[str] | None = None, progress: Callable[[int, int], None] | None = None) -> dict:
    """Checks offers not checked for a long time (or specific uids). Returns statistics."""
    ac = cfg.get("alive_check") or {}
    offers = db.offers_to_check(float(ac.get("hours", 24)), int(ac.get("max_per_run", 400)), uids)
    stats = {"checked": 0, "ok": 0, "dead": 0, "unknown": 0}
    if not offers:
        log("Online check: nothing to check (everything was checked recently)")
        return stats
    by_host: dict[str, list[dict]] = defaultdict(list)
    for o in offers:
        by_host[urlparse(o["url"]).netloc].append(o)
    delay = tuple(ac.get("delay_seconds", (1.0, 2.5)))
    markers = ac.get("expired_markers") or []
    phrases = ((cfg.get("blacklist") or {}).get("phrases")) or []
    total = len(offers)
    lock = threading.Lock()
    log(f"Online check: checking {total} offers on {len(by_host)} sites…")
    if progress:
        progress(0, total)

    def worker(host: str, items: list[dict]):
        s = requests.Session()
        s.headers.update(BASE_HEADERS)
        lo, hi = HOST_DELAY.get(host, delay)
        blocked_in_row = 0
        for i, o in enumerate(items):
            if should_stop():
                return
            if i:
                time.sleep(random.uniform(lo, hi))
            res = check_one(s, o["source"], o["url"], markers, phrases)
            db.save_alive(o["uid"], res["state"], res.get("note", ""), res.get("req_years"), res.get("skills"),
                          res.get("flags") if res["state"] == "ok" else None, res.get("company_url", ""),
                          res.get("english"))
            if is_ok(res) and is_text_kept(o) and not has_saved_text(o):
                db.save_page_text(o["uid"], res.get("text", ""))
            with lock:
                stats["checked"] += 1
                stats[res["state"]] += 1
                if progress:
                    progress(stats["checked"], total)
            if res["state"] == "dead":
                log(f"  ✕ {o['title'][:60]} – {res['note']}")
            blocked_in_row = blocked_in_row + 1 if res["state"] == "unknown" and "HTTP 4" in res.get("note", "") else 0
            if blocked_in_row >= 5:
                log(f"  {host}: blocked 5 times in a row – the rest will be checked next time")
                return

    with ThreadPoolExecutor(max_workers=min(8, len(by_host))) as ex:
        for f in [ex.submit(worker, h, items) for h, items in by_host.items()]:
            try:
                f.result()
            except Exception as e:   # an error in one site does not stop the rest
                log(f"  check error: {e}")
    log(f"Online check: checked {stats['checked']}, expired {stats['dead']}, "
        f"could not check {stats['unknown']}")
    return stats
