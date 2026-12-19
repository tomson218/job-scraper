"""Heuristics: level, work mode, contract types, matching phrases."""
from __future__ import annotations

import re

from scraper.settings.config import keyword_label, keyword_variants

_JUNIOR = re.compile(r"\b(junior|jr\.?|młodsz\w*|mlodsz\w*|staż\w*|staz\w*|stażyst\w*|praktyk\w*|intern\w*|trainee|entry[- ]level|absolwent\w*|graduate)\b", re.I)
_SENIOR = re.compile(r"\b(senior|sr\.?|starsz\w*|lead|principal|staff|head of|ekspert\w*|expert)\b", re.I)
_MID = re.compile(r"\b(mid|regular|średni\w*)\b", re.I)


#: checked in this order – "Senior Junior Mentor" is junior
_LEVEL_PATTERNS = (("junior", _JUNIOR), ("senior", _SENIOR), ("mid", _MID))


def detect_level(title: str) -> str:
    return next((level for level, rx in _LEVEL_PATTERNS if rx.search(title or "")), "")


#: words of a board's level field -> our level, checked in this order
_LEVEL_WORDS = (("junior", ("junior", "trainee", "intern", "entry")), ("mid", ("mid", "regular")),
                ("senior", ("senior", "lead", "expert", "manager", "head", "c_level")))


def is_any_in(words: tuple[str, ...], text: str) -> bool:
    return any(x in text for x in words)


def normalize_level(raw: str) -> str:
    r = (raw or "").lower()
    return next((level for level, words in _LEVEL_WORDS if is_any_in(words, r)), "")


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


def is_word_phrase(phrase: str) -> bool:
    """Short / single-word phrases are matched as a whole "word"."""
    return len(phrase) <= 4 or re.fullmatch(r"[\w#+.]+", phrase) is not None


def is_variant_in(text: str, variant: str) -> bool:
    phrase = variant.lower()
    if is_word_phrase(phrase):
        return re.search(r"(?<![a-z0-9])" + re.escape(phrase) + r"(?![a-z0-9#+])", text) is not None
    return phrase in text


def is_entry_in(text: str, entry: str) -> bool:
    return any(is_variant_in(text, v) for v in keyword_variants(entry))


def match_keywords(text: str, keyword_entries: list[str]) -> list[str]:
    """Returns labels of config phrases that match the text (title + tags)."""
    t = " " + (text or "").lower() + " "
    return [keyword_label(entry) for entry in keyword_entries if is_entry_in(t, entry)]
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
