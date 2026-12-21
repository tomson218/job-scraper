"""The employer's own apply link on an offer page (an external form or "apply on the company site")."""
from __future__ import annotations

import re
from urllib.parse import urlparse

from bs4 import BeautifulSoup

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
