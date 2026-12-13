"""Employment type (working time) from an offer text: full-time, part-time, temporary / seasonal.

An offer can name several ("pełny etat / część etatu"). Nothing found = no information (the filter's "no info").
"""
from __future__ import annotations

import re

ORDER = ["full", "part", "temp"]
LABELS = {"full": "Full-time", "part": "Part-time", "temp": "Temporary"}
_RX = [
    # "niepełny etat" is part-time, so "pełny" must not follow "nie"
    ("full", re.compile(r"(?<!nie)pe[łl]n\w*\s+(etat|wymiar)\w*|pe[łl]en\s+etat|ca[łl]y\s+etat|\b1/1\s+etat\w*|"
                        r"\bfull[-_ ]?time\b", re.I)),
    ("part", re.compile(r"cz[ęe][śs][ćc]\w*\s+etat\w*|niepe[łl]n\w*\s+(etat|wymiar)\w*|p[óo][łl]\s+etat\w*|"
                        r"\b[1-3]/[2-4]\s+etat\w*|\bpart[-_ ]?time\b", re.I)),
    ("temp", re.compile(r"prac\w*\s+tymczasow\w*|\btemporary\b|\bdorywcz\w*|sezonow\w*|\bseasonal\b", re.I)),
]


def detect(text: str) -> list[str]:
    """Employment types named in `text`, in ORDER. Empty list = not stated."""
    return [key for key, rx in _RX if rx.search(text or "")]
