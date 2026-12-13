"""A CV tailored to an offer: content (cv_tailor.py), the Word file (cv_docx.py) and the API (/api/cv/tailor/<uid>)."""
from __future__ import annotations

import io
import re
import zipfile
from xml.etree import ElementTree

import pytest

from scraper.cv import cv_details, cv_docx, cv_tailor
from scraper.parsing import models

PROFILE = {"id": "data", "name": "Data", "skills": ["SQL", "Excel", "Tableau"], "roles": ["Data Analyst"],
           "years": 3.0, "level": "mid"}
OFFER = {"title": "Data Analyst (k/m) | Kraków", "company": "Alfa & Beta S.A.", "tags": "SQL, Python, Power BI"}
DETAILS = {**cv_details.empty(), "full_name": "Jan Łęcki", "email": "jan@example.com", "phone": "+48 600 000 000",
           "links": "linkedin.com/in/jan\ngithub.com/jan",
           "experience": "Data Analyst – Gamma – 2021–2024\n- Built sales reports\nMoved reporting to SQL\n\n"
                         "Junior Analyst – Delta – 2019–2021\n• Excel dashboards",
           "education": "Uniwersytet Ekonomiczny – 2019", "languages": "English – B2\nPolish – native"}


def _document_text(docx: bytes) -> list[str]:
    """Paragraph texts of a .docx, in order."""
    with zipfile.ZipFile(io.BytesIO(docx)) as z:
        root = ElementTree.fromstring(z.read("word/document.xml"))
    w = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    return ["".join(t.text or "" for t in p.iter(f"{w}t")) for p in root.iter(f"{w}p")]


# ------------------------------------------------------------------ content

@pytest.mark.parametrize("title, expected", [
    ("Data Analyst (k/m) | Kraków", "Data Analyst"),
    ("Analityk danych (K/M/N)", "Analityk danych"),
    ("Specjalista ds. BI (m/k/x*) – zdalnie", "Specjalista ds. BI – zdalnie"),
    ("Python Developer", "Python Developer"),
])
def test_the_headline_is_the_position_without_the_gender_marker(title, expected):
    result = cv_tailor.headline(title)

    assert result == expected


def test_the_offer_skills_are_split_into_mine_and_missing():
    result = cv_tailor.plan(OFFER, PROFILE)

    expected = {"matched": ["SQL"], "missing": ["Python", "Power BI"], "other": ["Excel", "Tableau"]}
    assert result == expected


def test_only_ticked_skills_the_offer_asks_for_get_into_the_cv():
    result = cv_tailor.confirmed(["Python", "Power BI"], ["power bi", "Kubernetes"])

    expected = ["Power BI"]
    assert result == expected


@pytest.mark.parametrize("language, own, years, expected", [
    ("en", "", 3.0, "Data Analyst with 3 years of professional experience. Skills relevant to this role: SQL, Python."),
    ("en", "", 1.0, "Data Analyst with 1 year of professional experience. Skills relevant to this role: SQL, Python."),
    ("pl", "", 2.0, "Data Analyst – 2 lata doświadczenia zawodowego. Umiejętności istotne dla tego stanowiska: SQL, Python."),
    ("pl", "", 5.0, "Data Analyst – 5 lat doświadczenia zawodowego. Umiejętności istotne dla tego stanowiska: SQL, Python."),
    ("pl", "", 1.5, "Data Analyst – 1,5 roku doświadczenia zawodowego. Umiejętności istotne dla tego stanowiska: SQL, Python."),
    ("en", "I turn data into decisions.", 3.0, "I turn data into decisions. Skills relevant to this role: SQL, Python."),
    ("en", "", 0.0, "Skills relevant to this role: SQL, Python."),
])
def test_the_summary_uses_your_own_text_or_your_years(language, own, years, expected):
    result = cv_tailor.summary(language, own, "Data Analyst", years, ["SQL", "Python"])

    assert result == expected


def test_experience_text_becomes_blocks_with_bullets():
    result = cv_tailor.blocks(DETAILS["experience"])

    expected = [
        {"heading": "Data Analyst – Gamma – 2021–2024",
         "lines": [{"text": "Built sales reports", "bullet": True}, {"text": "Moved reporting to SQL", "bullet": False}]},
        {"heading": "Junior Analyst – Delta – 2019–2021", "lines": [{"text": "Excel dashboards", "bullet": True}]},
    ]
    assert result == expected


def test_ticked_skills_are_added_to_the_profile_once():
    result = cv_tailor.with_skills([PROFILE, {**PROFILE, "id": "other"}], "data", ["Power BI", "sql"])

    expected = (["SQL", "Excel", "Tableau", "Power BI"], ["SQL", "Excel", "Tableau"])
    assert (result[0]["skills"], result[1]["skills"]) == expected


def test_the_file_name_is_plain_ascii():
    result = cv_tailor.file_name("Jan Łęcki", OFFER)

    expected = "CV Jan Lecki - Alfa Beta S.A.docx"
    assert result == expected


# ------------------------------------------------------------------ the Word file

def test_the_word_file_has_the_sections_in_order_with_key_skills_first():
    cv = cv_tailor.build(OFFER, PROFILE, cv_details.normalize(DETAILS), ["Power BI"])

    result = _document_text(cv_docx.render(cv))

    expected = [
        "Jan Łęcki", "Data Analyst", "jan@example.com  |  +48 600 000 000  |  linkedin.com/in/jan  |  github.com/jan",
        "Summary", "Data Analyst with 3 years of professional experience. Skills relevant to this role: SQL, Power BI.",
        "Key skills for this role", "SQL · Power BI",
        "Experience", "Data Analyst – Gamma – 2021–2024", "•  Built sales reports", "Moved reporting to SQL",
        "Junior Analyst – Delta – 2019–2021", "•  Excel dashboards",
        "Other skills", "Excel · Tableau",
        "Education", "Uniwersytet Ekonomiczny – 2019",
        "Languages", "•  English – B2", "•  Polish – native",
        cv_details.DEFAULT_CLAUSE,
    ]
    assert result == expected


def test_the_word_file_is_a_valid_package_and_escapes_special_characters():
    details = cv_details.normalize({**DETAILS, "full_name": "Jan <Dev> & Co", "language": "pl"})

    docx = cv_docx.render(cv_tailor.build(OFFER, PROFILE, details, []))
    with zipfile.ZipFile(io.BytesIO(docx)) as z:
        names = sorted(z.namelist())
    texts = _document_text(docx)

    result = (names, texts[0], "Doświadczenie zawodowe" in texts, "Python" in " ".join(texts))
    expected = (["[Content_Types].xml", "_rels/.rels", "word/_rels/document.xml.rels", "word/document.xml",
                 "word/styles.xml"], "Jan <Dev> & Co", True, False)
    assert result == expected


# ------------------------------------------------------------------ API

@pytest.fixture
def tailoring(client, seed):
    """An offer, a CV profile and (optionally) the personal details of the logged-in account."""
    uid, = seed(models.Offer(source="justjoin", title="Data Analyst (k/m)", url="https://justjoin.it/job-offer/da-1",
                             company="Alfa", tags=["SQL", "Python", "Power BI"]))
    client.put("/api/config", json={"cv_profiles": [PROFILE]})
    return uid


def test_the_preview_lists_matched_and_missing_skills_and_missing_details(client, tailoring):
    result = client.get(f"/api/cv/tailor/{tailoring}").get_json()

    expected = {"profile": "data", "profile_name": "Data", "headline": "Data Analyst", "matched": ["SQL"],
                "missing": ["Python", "Power BI"], "other": ["Excel", "Tableau"], "language": "en",
                "missing_details": ["full_name", "email", "experience"]}
    assert result == expected


def test_without_personal_details_no_file_is_made(client, tailoring):
    r = client.post(f"/api/cv/tailor/{tailoring}", json={"profile": "data"})

    result = (r.status_code, "full_name" in r.get_json()["error"])
    expected = (400, True)
    assert result == expected


def test_the_cv_downloads_as_word_and_can_save_the_ticked_skills(client, tailoring):
    client.put("/api/config", json={"cv_details": DETAILS})

    r = client.post(f"/api/cv/tailor/{tailoring}",
                    json={"profile": "data", "skills": ["Power BI"], "save_skills": True})
    profile = client.get("/api/config").get_json()["cv_profiles"][0]

    result = (r.status_code, r.mimetype, re.search(r'filename="?([^";]+)', r.headers["Content-Disposition"]).group(1),
              "SQL · Power BI" in _document_text(r.data), profile["skills"])
    expected = (200, cv_docx_mime(), "CV Jan Lecki - Alfa.docx", True, ["SQL", "Excel", "Tableau", "Power BI"])
    assert result == expected


def cv_docx_mime() -> str:
    from api.cv import DOCX_MIME
    return DOCX_MIME


@pytest.mark.parametrize("path", ["/api/cv/tailor/nope", "/api/cv/tailor/{uid}?profile=nope"])
def test_an_unknown_offer_or_profile_is_404(client, tailoring, path):
    result = client.get(path.format(uid=tailoring)).status_code

    expected = 404
    assert result == expected


def test_personal_details_are_saved_trimmed_with_defaults(client):
    client.put("/api/config", json={"cv_details": {"full_name": "  Jan  ", "language": "de", "hack": "x"}})

    result = client.get("/api/config").get_json()["cv_details"]

    expected = {**cv_details.empty(), "full_name": "Jan"}
    assert result == expected

