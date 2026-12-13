"""Heuristics: level, work mode, contract types, matching phrases."""
from __future__ import annotations

import re

from scraper.settings.config import keyword_label, keyword_variants

_JUNIOR = re.compile(r"\b(junior|jr\.?|młodsz\w*|mlodsz\w*|staż\w*|staz\w*|stażyst\w*|praktyk\w*|intern\w*|trainee|entry[- ]level|absolwent\w*|graduate)\b", re.I)
_SENIOR = re.compile(r"\b(senior|sr\.?|starsz\w*|lead|principal|staff|head of|ekspert\w*|expert)\b", re.I)
_MID = re.compile(r"\b(mid|regular|średni\w*)\b", re.I)


def detect_level(title: str) -> str:
    if _JUNIOR.search(title or ""):
        return "junior"
    if _SENIOR.search(title or ""):
        return "senior"
    if _MID.search(title or ""):
        return "mid"
    return ""


def normalize_level(raw: str) -> str:
    r = (raw or "").lower()
    if any(x in r for x in ("junior", "trainee", "intern", "entry")):
        return "junior"
    if any(x in r for x in ("mid", "regular")):
        return "mid"
    if any(x in r for x in ("senior", "lead", "expert", "manager", "head", "c_level")):
        return "senior"
    return ""


def detect_work_mode(remote: bool, text: str) -> str:
    """remote (fully remote possible) / hybrid / office / "" – from the board flag or the location text."""
    if remote:
        return "remote"
    if re.search(r"hybryd\w*|hybrid", text or "", re.I):
        return "hybrid"
    if re.search(r"stacjonarn\w*|on-?site|full-office", text or "", re.I):
        return "office"
    return ""


def work_mode_from(modes: str, remote: bool) -> str:
    """Work mode from the board's list of modes (lower case, joined with spaces)."""
    if remote:
        return "remote"
    if "hybr" in modes:
        return "hybrid"
    if "stacjonar" in modes or "office" in modes:
        return "office"
    return ""


def detect_remote(text: str) -> bool:
    return bool(re.search(r"\b(zdaln\w*|remote|home office|praca z domu|100% remote)\b", text or "", re.I))


def match_keywords(text: str, keyword_entries: list[str]) -> list[str]:
    """Returns labels of config phrases that match the text (title + tags)."""
    t = " " + (text or "").lower() + " "
    found = []
    for entry in keyword_entries:
        for v in keyword_variants(entry):
            vl = v.lower()
            # short / single-word phrases are matched as a whole "word"
            if len(vl) <= 4 or re.fullmatch(r"[\w#+.]+", vl):
                pat = r"(?<![a-z0-9])" + re.escape(vl) + r"(?![a-z0-9#+])"
                if re.search(pat, t):
                    found.append(keyword_label(entry))
                    break
            elif vl in t:
                found.append(keyword_label(entry))
                break
    return found
CONTRACT_ORDER = ["uop", "b2b", "zlecenie", "dzielo", "staz"]
CONTRACT_LABELS = {"uop": "UoP", "b2b": "B2B", "zlecenie": "Mandate", "dzielo": "Specific-task", "staz": "Internship"}
_CONTRACT_RX = [
    ("uop", re.compile(r"\buop\b|umow\w* o prac|permanent|contract of employment|employment contract", re.I)),
    ("b2b", re.compile(r"\bb2b\b|business[- ]to[- ]business", re.I)),
    ("zlecenie", re.compile(r"zleceni\w*|\bmandate\b|mandate[_ ]contract|contract of mandate", re.I)),
    ("dzielo", re.compile(r"o dzie[łl]o|\buod\b|specific[-_ ]task|contract for specific", re.I)),
    ("staz", re.compile(r"\bsta[żz]\w*|praktyk\w*|\bintern(ship)?\b|\btrainee\b", re.I)),
]


def detect_contracts(text: str) -> list[str]:
    """Contract types from tags / title / salary description. Empty list = no information."""
    out = []
    for key, rx in _CONTRACT_RX:
        if rx.search(text or ""):
            out.append(key)
    return out


def is_excluded(title: str, exclude: list[str]) -> bool:
    t = (title or "").lower()
    return any(x.strip() and x.strip().lower() in t for x in exclude or [])
