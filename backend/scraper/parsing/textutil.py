"""Cleaning and normalising texts, URLs, dates and packed lists."""
from __future__ import annotations

import re
import unicodedata
from datetime import datetime, timezone


def clean(s) -> str:
    if s is None:
        return ""
    return re.sub(r"\s+", " ", str(s)).strip()


def strip_diacritics(s: str) -> str:
    """Lowercase, without Polish (and other) diacritics: "Łódź" -> "lodz"."""
    s = unicodedata.normalize("NFKD", (s or "").lower().replace("ł", "l"))
    return "".join(c for c in s if not unicodedata.combining(c))


def norm(s: str) -> str:
    s = strip_diacritics(s)
    s = re.sub(r"\((m|k|f|x)[/ ]*(k|m|x|f)?[/ ]*(x|n)?\)", " ", s)    # (k/m/x)
    return re.sub(r"[^a-z0-9#+]+", " ", s).strip()


def company_core(s: str) -> str:
    s = norm(s)
    return re.sub(r"\b(sp|z|o|oo|s a|sa|spolka|sk|gmbh|ltd|inc|llc|poland|polska)\b", " ", s).strip()


def canonical_url(url: str) -> str:
    url = (url or "").strip()
    # strip tracking parameters (searchId, s=, trk, refId...) – keep the path
    if "remotive.com" in url:
        return url.split("#")[0]
    url = url.split("?")[0].split("#")[0].rstrip("/")
    if "olx.pl" in url:
        # OLX serves the same ad as /d/oferta/..., or as /oferta/..., sometimes from m.olx.pl
        # and with a ";promoted" suffix – without normalisation every refresh created a "new" offer
        url = re.sub(r"^https?://(www\.|m\.)?olx\.pl", "https://www.olx.pl", url)
        url = url.replace("/d/oferta/", "/oferta/").split(";")[0]
    return url


def pack(values) -> str:
    """['uop','b2b'] -> ',uop,b2b,' (easy SQL filtering with LIKE '%,uop,%')."""
    vals = [v for v in values if v]
    return f",{','.join(vals)}," if vals else ""


def unpack(s: str) -> list[str]:
    return [x for x in (s or "").split(",") if x]


def is_epoch(v) -> bool:
    return isinstance(v, (int, float)) or (isinstance(v, str) and v.isdigit())


def _from_epoch(v) -> str:
    """Seconds or milliseconds since 1970."""
    x = float(v)
    x = x / 1000 if x > 1e12 else x
    return datetime.fromtimestamp(x, tz=timezone.utc).isoformat(timespec="seconds")


def _from_text(v) -> str:
    """An ISO date; one without a time zone is UTC."""
    dt = datetime.fromisoformat(str(v).strip().replace("Z", "+00:00"))
    dt = dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt
    return dt.astimezone(timezone.utc).isoformat(timespec="seconds")


def iso(v) -> str:
    """Converts various date formats (ms epoch, s epoch, ISO) to ISO 8601 UTC."""
    if v in (None, ""):
        return ""
    try:
        return _from_epoch(v) if is_epoch(v) else _from_text(v)
    except Exception:
        return ""
