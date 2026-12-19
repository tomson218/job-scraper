"""A CV tailored to one offer, from a template (no AI): what goes in and in which order.

* Skills: first the offer's skills you have (in the offer's order), then the ones it asks for that you ticked
  "I have this skill" – never a skill you did not confirm – then the rest of the profile.
* Headline: the offer's position without the gender marker ("Analityk danych (k/m)" -> "Analityk danych").
* Summary: your own summary (or a sentence from the profile's years), plus a line with the skills this offer wants.
* Experience, education, languages and the consent clause come from your details (cv_details.py).
"""
from __future__ import annotations

import re
import unicodedata

from scraper.cv import fit
from scraper.common.predicates import is_present

HEADINGS = {
    "en": {"summary": "Summary", "key_skills": "Key skills for this role", "other_skills": "Other skills",
           "experience": "Experience", "education": "Education", "languages": "Languages"},
    "pl": {"summary": "Podsumowanie", "key_skills": "Kluczowe umiejętności", "other_skills": "Pozostałe umiejętności",
           "experience": "Doświadczenie zawodowe", "education": "Wykształcenie", "languages": "Języki"},
}
#: "(k/m)", "(M/K/N)", "(m/k/x*)" – the gender marker of Polish job titles
_GENDER = re.compile(r"\s*\(\s*[kmnx](?:\s*/\s*[kmnx])+\s*\*?\s*\)", re.I)
_BULLET = re.compile(r"^\s*[-•*]\s*")
MAX_SUMMARY_SKILLS = 5


def _key(skill: str) -> str:
    return skill.lower()


def is_bullet(line: str) -> bool:
    return bool(_BULLET.match(line))


def is_whole_number(value: float) -> bool:
    return float(value).is_integer()


def _keys(values: list[str]) -> set[str]:
    return {_key(s) for s in values}


def _split(values: list[str], keys: set[str]) -> tuple[list[str], list[str]]:
    """(values whose key is in `keys`, the rest), each in their order."""
    return [s for s in values if _key(s) in keys], [s for s in values if _key(s) not in keys]


def plan(offer: dict, profile: dict) -> dict:
    """The offer's skills split into those in the profile and those missing, plus the profile's other skills."""
    wanted = fit.offer_skills(offer)
    matched, missing = _split(wanted, _keys(profile["skills"]))
    _, other = _split(profile["skills"], _keys(wanted))
    return {"matched": matched, "missing": missing, "other": other}


def confirmed(missing: list[str], ticked: list[str]) -> list[str]:
    """The ticked skills that the offer really asks for (in the offer's order) – nothing else gets in."""
    chosen = {_key(s) for s in ticked}
    return [s for s in missing if _key(s) in chosen]


def with_skills(profiles: list[dict], profile_id: str, added: list[str]) -> list[dict]:
    """The profiles with `added` appended to one profile's skills (skills already there are not repeated)."""
    def extended(p: dict) -> dict:
        have = {_key(s) for s in p["skills"]}
        return {**p, "skills": [*p["skills"], *(s for s in added if _key(s) not in have)]}
    return [extended(p) if p["id"] == profile_id else p for p in profiles]


def headline(title: str) -> str:
    """'Młodszy Analityk Danych (k/m) | Kraków' -> 'Młodszy Analityk Danych'."""
    first = title.split(" | ")[0]
    return re.sub(r"\s{2,}", " ", _GENDER.sub("", first)).strip(" -–|")


def is_one(n: float) -> bool:
    return n == 1


def is_polish(language: str) -> bool:
    return language == "pl"


def has_experience_years(years: float) -> bool:
    return years > 0


def is_polish_few(n: int) -> bool:
    """2–4, 22–24… take "lata" in Polish; 12–14 do not."""
    return n % 10 in (2, 3, 4) and n % 100 not in (12, 13, 14)


def _years_en(years: float) -> str:
    shown = int(years) if is_whole_number(years) else years
    return f"{shown} year" if is_one(shown) else f"{shown} years"


def _years_pl(years: float) -> str:
    if not is_whole_number(years):
        return f"{str(years).replace('.', ',')} roku"
    n = int(years)
    if is_one(n):
        return "1 rok"
    return f"{n} lata" if is_polish_few(n) else f"{n} lat"


def _experience_sentence(language: str, title: str, years: float) -> str:
    if is_polish(language):
        return f"{title} – {_years_pl(years)} doświadczenia zawodowego."
    return f"{title} with {_years_en(years)} of professional experience."


def _skills_sentence(language: str, top: str) -> str:
    if is_polish(language):
        return f"Umiejętności istotne dla tego stanowiska: {top}."
    return f"Skills relevant to this role: {top}."


def summary(language: str, own: str, title: str, years: float, key_skills: list[str]) -> str:
    """Your own summary (or a sentence from your years of experience) + the skills this offer wants."""
    sentences = []
    if is_present(own):
        sentences.append(own)
    elif has_experience_years(years):
        sentences.append(_experience_sentence(language, title, years))
    if is_present(key_skills):
        sentences.append(_skills_sentence(language, ", ".join(key_skills[:MAX_SUMMARY_SKILLS])))
    return " ".join(sentences)


def blocks(text: str) -> list[dict]:
    """Experience / education text -> [{heading, lines: [{text, bullet}]}] (see cv_details.py for the format)."""
    out = []
    for chunk in re.split(r"\n\s*\n", text.strip()):
        lines = [line.rstrip() for line in chunk.splitlines() if line.strip()]
        if is_present(lines):
            out.append({"heading": lines[0].strip(),
                        "lines": [{"text": _BULLET.sub("", line).strip(), "bullet": is_bullet(line)}
                                  for line in lines[1:]]})
    return out


def _lines(text: str) -> list[str]:
    return [line.strip() for line in text.splitlines() if line.strip()]


def build(offer: dict, profile: dict, details: dict, ticked: list[str]) -> dict:
    """Everything the document shows, in order (rendered by cv_docx.py)."""
    language = details["language"]
    parts = plan(offer, profile)
    key_skills = parts["matched"] + confirmed(parts["missing"], ticked)
    title = headline(offer.get("title") or "")
    contact = [details["email"], details["phone"], details["location"], *_lines(details["links"])]
    return {
        "language": language,
        "headings": HEADINGS[language],
        "name": details["full_name"],
        "headline": title,
        "contact": [c for c in contact if c],
        "summary": summary(language, details["summary"], title, profile["years"], key_skills),
        "key_skills": key_skills,
        "other_skills": parts["other"],
        "experience": blocks(details["experience"]),
        "education": blocks(details["education"]),
        "languages": _lines(details["languages"]),
        "clause": details["clause"],
    }


def file_name(name: str, offer: dict) -> str:
    """'CV Jan Kowalski - Alfa S.A.docx' in plain ASCII (safe for every mail client and file system)."""
    target = offer.get("company") or headline(offer.get("title") or "") or "offer"
    raw = f"CV {name or 'candidate'} - {target}"
    ascii_only = re.sub(r"[^A-Za-z0-9 .-]+", " ", _ascii(raw))
    return re.sub(r"\s+", " ", ascii_only).strip()[:120].rstrip(" .") + ".docx"


def _ascii(text: str) -> str:
    swapped = text.replace("ł", "l").replace("Ł", "L")
    return unicodedata.normalize("NFKD", swapped).encode("ascii", "ignore").decode()
