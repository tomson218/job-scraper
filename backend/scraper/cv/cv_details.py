"""Personal details for generated CVs (setting `cv_details`, one per account): who you are and your history.

Experience and education are plain text: blocks separated by an empty line, the first line of a block is its heading
("Data Analyst – Alfa S.A. – 2021–2024"), lines starting with "-" or "•" are bullet points.
"""
from __future__ import annotations

from scraper.common.predicates import is_dict

LANGUAGES = ("en", "pl")
TEXT_FIELDS = ("full_name", "email", "phone", "location", "links", "summary", "experience", "education",
               "languages", "clause")
MAX_CHARS = 8000
#: the usual consent clause of Polish CVs – recruiters in Poland expect it (data, kept in Polish)
DEFAULT_CLAUSE = ("Wyrażam zgodę na przetwarzanie moich danych osobowych dla potrzeb niezbędnych do realizacji "
                  "procesu rekrutacji (zgodnie z Rozporządzeniem Parlamentu Europejskiego i Rady (UE) 2016/679 "
                  "z dnia 27 kwietnia 2016 r. – RODO).")
#: what a CV cannot do without
REQUIRED = ("full_name", "email", "experience")


def is_known_language(value: object) -> bool:
    return value in LANGUAGES


def empty() -> dict:
    return {**{k: "" for k in TEXT_FIELDS}, "clause": DEFAULT_CLAUSE, "language": "en"}


def normalize(raw: object) -> dict:
    """Only known fields, as trimmed text of limited length; unknown or broken input gives the defaults."""
    src = raw if is_dict(raw) else {}
    out = empty()
    for key in TEXT_FIELDS:
        if key in src:
            out[key] = str(src[key] or "").replace("\r\n", "\n").strip()[:MAX_CHARS]
    out["language"] = src.get("language") if is_known_language(src.get("language")) else "en"
    return out


def missing_fields(details: dict) -> list[str]:
    """Required fields that are still empty (the panel asks to fill them in)."""
    return [k for k in REQUIRED if not details.get(k)]
