"""Required English level from an offer text: "a" (A1/A2), "b" (B1/B2), "c" (C1/C2) or "" (not stated).

Only text right next to the word "English" / "angielski" is looked at, cut at the end of the sentence and at
other languages ("English B2, German C1" -> B2). A CEFR code (B2, C1…) wins over descriptive words
("fluent", "komunikatywny"…); when the offer names several levels ("B2/C1") the lowest one is kept – that is
the real minimum.
"""
from __future__ import annotations

import re

#: level buckets from the lowest to the highest
LEVELS = ("a", "b", "c")

_ENGLISH = re.compile(r"english|angielsk\w*|\bj\.?\s?ang\b\.?|\bang\.", re.I)
#: the context of a mention ends here (sentence / list item end, another language);
#: a dot ends a sentence only before a capitalised word – "min. C1" and "j. ang." do not
_STOP = re.compile(r"\.(?=\s+[A-ZĄĆĘŁŃÓŚŹŻ][a-ząćęłńóśźż])|[;\n•|]|\b(german|niemieck\w*|french|francusk\w*|spanish|hiszpańsk\w*|"
                   r"italian|włosk\w*|russian|rosyjsk\w*|ukrainian|ukraińsk\w*|czech|czesk\w*|dutch|"
                   r"niderlandzk\w*|swedish|szwedzk\w*|norwegian|norwesk\w*|danish|duńsk\w*)\b", re.I)
_CEFR = re.compile(r"\b([abc])\s?([12])\b\+?", re.I)
#: descriptive words -> level bucket (checked in this order: "upper-intermediate" before "intermediate")
_WORDS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"pre[-\s]?intermediate|elementary|basic|podstawow\w*", re.I), "a"),
    (re.compile(r"fluent\w*|fluency|biegł\w*|advanced|zaawansowan\w*|proficien\w*|native|excellent|"
                r"very good|bardzo dobr\w*", re.I), "c"),
    (re.compile(r"intermediate|communicative|komunikatywn\w*|good|dobr\w*|średnio\w*", re.I), "b"),
)
_BEFORE = 45   # characters before the word "English" ("komunikatywna znajomość języka angielskiego")
_AFTER = 70    # characters after it ("English: B2", "angielski na poziomie min. B2")


def _is_found(match: re.Match[str] | None) -> bool:
    return match is not None


def _is_any(items: list) -> bool:
    return len(items) > 0


def _context(text: str, start: int, end: int) -> tuple[str, str]:
    """Text just before and just after one mention, cut at the nearest sentence / language boundary."""
    before = text[max(0, start - _BEFORE):start]
    after = text[end:end + _AFTER]
    stops_before = list(_STOP.finditer(before))
    if _is_any(stops_before):
        before = before[stops_before[-1].end():]
    stop_after = _STOP.search(after)
    if _is_found(stop_after):
        after = after[:stop_after.start()]
    return before, after


def _cefr_levels(snippet: str) -> list[str]:
    return [m.group(1).lower() for m in _CEFR.finditer(snippet)]


def _word_levels(snippet: str) -> list[str]:
    found: list[str] = []
    rest = snippet
    for rx, level in _WORDS:
        if _is_found(rx.search(rest)):
            found.append(level)
            rest = rx.sub(" ", rest)   # "pre-intermediate" must not count again as "intermediate"
    return found


def _lowest(levels: list[str]) -> str:
    return min(levels, key=LEVELS.index) if _is_any(levels) else ""


def detect(text: str | None) -> str:
    """The lowest English level the offer asks for ("a" / "b" / "c"), or "" when it says nothing about it."""
    cefr: list[str] = []
    words: list[str] = []
    for m in _ENGLISH.finditer(text or ""):
        before, after = _context(text or "", m.start(), m.end())
        snippet = f"{before} {after}"
        cefr += _cefr_levels(snippet)
        words += _word_levels(snippet)
    return _lowest(cefr) or _lowest(words)
