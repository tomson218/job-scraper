"""Reading an offer page for the online check: did the board redirect away from the offer, and its plain text."""
from __future__ import annotations

import re
from urllib.parse import urlparse

from bs4 import BeautifulSoup

from scraper.parsing.textutil import canonical_url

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

MAX_PLAIN_TEXT_CHARS = 300_000


def _main_domain(netloc: str) -> list[str]:
    return netloc.split(".")[-2:]


def _path_depth(url: str) -> int:
    return urlparse(url).path.strip("/").count("/")


def redirected_away(source: str, start: str, final: str) -> bool:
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


def plain_text(html: str, keep_json: bool = True) -> str:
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
