from conftest import USER
"""Offline tests of parsers and the database (no internet): python -m pytest -q  or  python tests/test_parsers.py"""
import json
import os
import sys
import tempfile
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from scraper.parsing import detect, salary
from scraper.storage import db
from scraper.parsing import models, geo, skills
from scraper.cv import fit
from scraper.jobs import alive
from scraper.settings.config import merge_keywords
from scraper.web.generic import offers_from_links, soup_links, offers_from_json
from scraper.sources.justjoin import JustJoin
from scraper.sources.nofluffjobs import NoFluffJobs
from scraper.sources.olx import Olx
from scraper.sources.linkedin import LinkedIn
from scraper.sources.pracuj import Pracuj
from scraper.sources.theprotocol import TheProtocol

KW = ["Data Engineer", "Python Developer|Python", "C#|.NET", "SQL", "Node.js|NodeJS|Node", "Excel",
      "Frontend|Front-end|Front End", "Bazy danych|Database|Baz danych|DBA"]



def test_keywords():
    result = {
        "c_sharp": detect.match_keywords("Junior C# Developer", KW),
        "dotnet": detect.match_keywords("Senior .NET Engineer", KW),
        "sql_in_mixed": "SQL" in detect.match_keywords("Analityk SQL / Excel", KW),
        "excel_in_mixed": "Excel" in detect.match_keywords("Analityk SQL / Excel", KW),
        "whole_words_only": detect.match_keywords("Pythonista wanted", KW),
        "frontend": detect.match_keywords("Front-end Developer (React)", KW),
        "databases": detect.match_keywords("Administrator baz danych", KW),
        "node": detect.match_keywords("Backend Node.js Dev", KW),
    }
    expected = {
        "c_sharp": ["C#"],
        "dotnet": ["C#"],
        "sql_in_mixed": True,
        "excel_in_mixed": True,
        "whole_words_only": [],
        "frontend": ["Frontend"],
        "databases": ["Bazy danych"],
        "node": ["Node.js"],
    }
    assert result == expected


def test_levels_salary():
    o = models.Offer("x", "t", "u", salary_min=100, salary_max=120, salary_period="hour")

    result = {
        "mlodszy": detect.detect_level("Młodszy Analityk Danych"),
        "stazysta": detect.detect_level("Stażysta w dziale IT"),
        "senior": detect.detect_level("Senior Data Engineer"),
        "monthly_salary": salary.parse_salary_text("12 000–18 000 zł brutto / mies."),
        "hourly_period": salary.parse_salary_text("150 - 180 PLN / godz.")[3],
        "monthly_range": o.monthly_range(),
    }
    expected = {
        "mlodszy": "junior",
        "stazysta": "junior",
        "senior": "senior",
        "monthly_salary": (12000, 18000, "PLN", "month"),
        "hourly_period": "hour",
        "monthly_range": (16800, 20160),
    }
    assert result == expected


def test_justjoin():
    row = {"slug": "acme-data-engineer-krakow", "title": "Data Engineer", "companyName": "ACME",
           "workplaceType": "hybrid", "experienceLevel": "junior", "publishedAt": "2026-11-04T10:00:00Z",
           "multilocation": [{"city": "Kraków"}, {"city": "Kielce"}],
           "requiredSkills": [{"name": "Python", "level": 3}, {"name": "SQL", "level": 3}],
           "employmentTypes": [
               {"from": 9000, "to": 12000, "currency": "pln", "type": "permanent", "currencySource": "converted"},
               {"from": 16800, "to": 20160, "fromPerUnit": 100, "toPerUnit": 120, "unit": "hour",
                "currency": "pln", "type": "b2b", "currencySource": "original"}]}

    o = JustJoin.parse(row)

    result = {
        "url": o.url,
        "location": o.location,
        "level": o.level,
        "salary": (o.salary_min, o.salary_max, o.salary_period),
        "has_python": "Python" in o.tags,
    }
    expected = {
        "url": "https://justjoin.it/job-offer/acme-data-engineer-krakow",
        "location": "Kraków, Kielce",
        "level": "junior",
        "salary": (100, 120, "hour"),
        "has_python": True,
    }
    assert result == expected


def test_nofluff():
    p = {"id": "x", "name": "Firma", "title": "Junior Python Developer", "url": "junior-python-firma-remote",
         "location": {"places": [{"city": "Remote"}, {"city": "Warszawa"}], "fullyRemote": True},
         "salary": {"from": 8000, "to": 11000, "currency": "PLN", "type": "b2b"},
         "seniority": ["Junior"], "posted": 1762300000000, "technology": "Python", "category": "backend"}

    o = NoFluffJobs.parse(p)

    result = {
        "url_ok": o.url.endswith("/pl/job/junior-python-firma-remote"),
        "remote": bool(o.remote),
        "level": o.level,
        "location": o.location,
        "published_2025": o.published_at.startswith("2025"),
    }
    expected = {"url_ok": True, "remote": True, "level": "junior", "location": "Zdalnie, Warszawa",
                "published_2025": True}
    assert result == expected


def test_olx():
    x = {"title": "Analityk Excel", "url": "https://www.olx.pl/oferta/praca/analityk-CID4-ID1.html",
         "created_time": "2026-11-01T10:00:00+01:00", "location": {"city": {"name": "Kielce"}, "region": {"name": "Świętokrzyskie"}},
         "params": [{"key": "salary", "value": {"from": 5000, "to": 6500, "currency": "PLN", "type": "monthly"}},
                    {"key": "workplace", "value": {"label": "Praca zdalna"}}],
         "user": {"name": "Jan", "company_name": "Biuro XYZ"}}

    o = Olx.parse(x)

    result = (o.company, bool(o.remote), o.salary_min, o.location.startswith("Kielce"))
    expected = ("Biuro XYZ", True, 5000, True)
    assert result == expected


def test_linkedin():
    html = """<li><div class="base-card" data-entity-urn="urn:li:jobPosting:1">
      <a class="base-card__full-link" href="https://pl.linkedin.com/jobs/view/data-analyst-at-x-1?refId=abc&trk=y"></a>
      <h3 class="base-search-card__title"> Data Analyst </h3><h4 class="base-search-card__subtitle"><a>X Sp. z o.o.</a></h4>
      <span class="job-search-card__location">Kraków, Małopolskie</span><time datetime="2026-11-03">2 days ago</time></div></li>"""

    [o] = LinkedIn.parse(html)

    result = (o.url, o.company)
    expected = ("https://pl.linkedin.com/jobs/view/data-analyst-at-x-1", "X Sp. z o.o.")
    assert result == expected


def test_pracuj_next_data():
    data = {"props": {"pageProps": {"dehydratedState": {"queries": [{"state": {"data": {"groupedOffers": [
        {"jobTitle": "Młodszy Specjalista SQL", "companyName": "Bank", "salaryDisplayText": "7 000–9 000 zł brutto / mies.",
         "lastPublicated": "2026-11-04T08:00:00Z", "workModes": ["hybrid", "home-office"],
         "offers": [{"offerAbsoluteUri": "https://www.pracuj.pl/praca/mlodszy-specjalista-sql-kielce,oferta,1004?s=1",
                     "displayWorkplace": "Kielce"}]}]}}}]}}}}
    html = f'<html><script id="__NEXT_DATA__" type="application/json">{json.dumps(data)}</script></html>'
    p = Pracuj.__new__(Pracuj)

    [o] = p.parse_html(html)

    result = (o.url, o.salary_min, o.level, bool(o.remote))
    expected = ("https://www.pracuj.pl/praca/mlodszy-specjalista-sql-kielce,oferta,1004", 7000, "junior", True)
    assert result == expected


def test_theprotocol_next_data():
    data = {"props": {"pageProps": {"offersResponse": {"offers": [
        {"title": "Junior Frontend Developer", "offerUrlName": "junior-frontend-developer-acme-krakow,oferta,abc",
         "employer": {"name": "Acme"}, "workplace": [{"location": "Kraków"}], "workModes": ["remote"],
         "salary": {"from": 7000, "to": 9000, "currencySymbol": "zł", "timeUnit": "month"}}]}}}}
    html = f'<script id="__NEXT_DATA__">{json.dumps(data)}</script>'
    t = TheProtocol.__new__(TheProtocol)
    t.key = "theprotocol"

    [o] = t.parse_html(html)

    result = (o.company, bool(o.remote), o.salary_max)
    expected = ("Acme", True, 9000)
    assert result == expected


def test_offers_from_links():
    page = """<ul><li><a href="/offer/123/junior-sql-dev"><h3>Junior SQL Developer</h3></a>
      <div>Firma ABC</div><div>Kielce</div><div>6 000 - 8 000 PLN</div></li>
      <li><a href="/o-nas">O nas</a></li></ul>"""

    [o] = offers_from_links(soup_links(page, "https://solid.jobs"), "solidjobs", r"/offer/")

    result = (o.title, o.url)
    expected = ("Junior SQL Developer", "https://solid.jobs/offer/123/junior-sql-dev")
    assert result == expected


def test_db_roundtrip():
    tmp = Path(tempfile.mkdtemp()) / "t.db"
    db.DB_PATH = tmp
    db.init()
    o1 = models.Offer("justjoin", "Data Engineer", "https://a/1", company="ACME Sp. z o.o.", keywords=["Data Engineer"]).finalize()
    o2 = models.Offer("pracuj", "Data Engineer (K/M/X)", "https://b/2", company="ACME", keywords=["SQL"]).finalize()

    first_upsert = db.upsert([o1, o2])
    second_upsert = db.upsert([o1])
    all_rows, all_total = db.query_offers(USER, status="all")
    db.update_offer(USER, o1.uid, status="applied", starred=1)
    applied_rows, applied_total = db.query_offers(USER, status="applied")

    result = {
        "first_upsert": first_upsert,
        "second_upsert": second_upsert,
        "total": all_total,
        "duplicate_detected": bool(all_rows[0]["also_on"]),  # a duplicate across boards should be detected
        "applied_total": applied_total,
        "applied_starred": applied_rows[0]["starred"],
    }
    expected = {
        "first_upsert": 2,
        "second_upsert": 0,
        "total": 1,  # the same offer on two boards is one card (the other board is under "also on")
        "duplicate_detected": True,
        "applied_total": 1,
        "applied_starred": 1,
    }
    assert result == expected


def test_geo_and_contracts():
    row = models.Offer("olx", "Analityk", "https://m.olx.pl/d/oferta/praca/x-CID4-ID1.html#abc;promoted",
                       location="Jędrzejów, Świętokrzyskie", tags=["Umowa o pracę"]).finalize().to_row()

    result = {
        "krakow_kielce": geo.voivodeships("Kraków, Kielce"),
        "powiat": geo.voivodeships("powiat jędrzejowski"),
        "tomaszow": geo.voivodeships("Tomaszów Mazowiecki"),
        "english": geo.voivodeships("Warsaw, Mazowieckie, Poland"),
        "technology": geo.voivodeships(".NET"),
        "python_is_location": bool(geo.looks_like_location("Python")),
        "uop_b2b": detect.detect_contracts("UoP | B2B"),
        "mandate": detect.detect_contracts("MANDATE_CONTRACT"),
        "full_time": detect.detect_contracts("Pełny etat"),
        "url": row["url"],
        "voivodeship": row["voivodeship"],
        "contract": row["contract"],
    }
    expected = {
        "krakow_kielce": ["malopolskie", "swietokrzyskie"],
        "powiat": ["swietokrzyskie"],
        "tomaszow": ["lodzkie"],
        "english": ["mazowieckie"],
        "technology": [],
        "python_is_location": False,
        "uop_b2b": ["uop", "b2b"],
        "mandate": ["zlecenie"],
        "full_time": [],
        "url": "https://www.olx.pl/oferta/praca/x-CID4-ID1.html",
        "voivodeship": ",swietokrzyskie,",
        "contract": ",uop,",
    }
    assert result == expected


def test_solidjobs_lines():
    page = """<ul><li><a href="/offer/9/dev"><h3>Programista .NET</h3></a>
      <div>Asseco Poland S.A.</div><div>.NET</div><div>Python</div><div>Rzeszów</div></li></ul>"""

    [o] = offers_from_links(soup_links(page, "https://solid.jobs"), "solidjobs", r"/offer/")

    result = (o.company, o.location, ".NET" in o.tags)
    expected = ("Asseco Poland S.A.", "Rzeszów", True)
    assert result == expected


def _fresh_db():
    db.DB_PATH = Path(tempfile.mkdtemp()) / "t.db"
    db.init()


def test_variants_collapsed():
    _fresh_db()
    a = models.Offer("justjoin", "Data Engineer", "https://j/1", company="Sii Polska", location="Kraków, Gdańsk, Łódź").finalize()
    b = models.Offer("justjoin", "Data Engineer", "https://j/2", company="Sii Polska", location="Gdańsk, Łódź, Kraków").finalize()
    c = models.Offer("justjoin", "Data Engineer", "https://j/3", company="Sii Polska", location="Łódź, Wrocław").finalize()

    new_count = db.upsert([a, b, c])
    rows, total = db.query_offers(USER, status="all")
    repeated = db.upsert([b])

    result = {
        "new": new_count,
        "total": total,
        "variants": rows[0]["variants"],
        "voivodeships": set(geo.voivodeships(rows[0]["location"])),
        "repeated": repeated,
    }
    expected = {
        "new": 1,
        "total": 1,
        "variants": 2,
        "voivodeships": {"malopolskie", "pomorskie", "lodzkie", "dolnoslaskie"},
        "repeated": 0,
    }
    assert result == expected


def _companies(**kw) -> set[str]:
    return {r["company"] for r in db.query_offers(USER, status="all", **kw)[0]}


def test_filters():
    _fresh_db()
    offers = [
        models.Offer("pracuj", "Junior SQL", "https://p/1", company="A", location="Kielce", tags=["umowa o pracę"]),
        models.Offer("pracuj", "Senior Dev", "https://p/2", company="B", location="Gdańsk", tags=["kontrakt B2B"]),
        models.Offer("pracuj", "Analityk", "https://p/3", company="C", location="Zdalnie", remote=True, tags=["B2B", "UoP"]),
    ]
    db.upsert([o.finalize() for o in offers])

    result = {
        "uop": _companies(contracts=["uop"]),
        "hide_b2b_only": _companies(hide_b2b_only=True),
        "voivodeship": _companies(voivodeships=["swietokrzyskie"]),
        "voivodeship_with_remote": _companies(voivodeships=["swietokrzyskie"], with_remote=True),
        "max_level": _companies(max_level=1),
        "max_level_known_only": _companies(max_level=1, level_unknown=False),
    }
    expected = {
        "uop": {"A", "C"},
        "hide_b2b_only": {"A", "C"},
        "voivodeship": {"A"},
        "voivodeship_with_remote": {"A", "C"},
        "max_level": {"A", "C"},
        "max_level_known_only": {"A"},
    }
    assert result == expected


def test_bulk_star_and_hide_dead():
    _fresh_db()
    offers = [
        models.Offer("pracuj", "Junior SQL", "https://p/1", company="A", location="Kielce", tags=["umowa o pracę"]),
        models.Offer("pracuj", "Senior Dev", "https://p/2", company="B", location="Gdańsk", tags=["kontrakt B2B"]),
        models.Offer("pracuj", "Analityk", "https://p/3", company="C", location="Zdalnie", remote=True, tags=["B2B", "UoP"]),
    ]
    db.upsert([o.finalize() for o in offers])
    uids = [r["uid"] for r in db.query_offers(USER, status="all")[0]]

    starred = db.update_many(USER, uids, starred=1)
    db.save_alive(uids[0], "dead", "HTTP 404")

    result = (starred, db.stats(USER)["starred"], db.query_offers(USER, status="all", hide_dead=True)[1])
    expected = (3, 3, 2)
    assert result == expected


def test_migration_from_v1():
    import sqlite3
    path = Path(tempfile.mkdtemp()) / "old.db"
    con = sqlite3.connect(path)
    con.executescript(db.SCHEMA)          # old schema, without the new columns
    ins = ("INSERT INTO offers (uid, source, title, company, location, tags, url, dup_key, first_seen, last_seen, status, starred) "
           "VALUES (?,?,?,?,?,?,?,?,?,?,?,?)")
    t = "2026-11-05T10:00:00+00:00"
    con.executemany(ins, [
        ("u1", "justjoin", "Data Engineer", "GFT", "Kraków, Łódź", "B2B", "https://j/1", "data engineer|gft", t, t, "new", 0),
        ("u2", "justjoin", "Data Engineer", "GFT", "Łódź, Kraków", "B2B", "https://j/2", "data engineer|gft", t, t, "applied", 0),
        ("u3", "solidjobs", "Programista", "Firma", ".NET", "", "https://s/1", "programista|firma", t, t, "new", 0),
        ("o1", "olx", "Kierowca", "X", "Kielce", "", "https://www.olx.pl/d/oferta/praca/a-ID1.html", "", t, t, "rejected", 0),
        ("o2", "olx", "Kierowca", "X", "Kielce", "", "https://www.olx.pl/oferta/praca/a-ID1.html", "", t, t, "new", 0),
    ])
    con.commit(); con.close()
    db.DB_PATH = path

    db.init()
    rows, total = db.query_offers(USER, status="all")
    db.init()                               # a second migration breaks nothing
    total_after_second_init = db.query_offers(USER, status="all")[1]

    by = {r["source"]: r for r in rows}
    result = {
        "total": total,
        # the copy with your status is kept
        "justjoin": (by["justjoin"]["status"], by["justjoin"]["variants"], by["justjoin"]["contract"]),
        "justjoin_malopolskie": "malopolskie" in by["justjoin"]["voivodeship"],
        "solidjobs": (by["solidjobs"]["location"], ".NET" in by["solidjobs"]["tags"]),
        "olx": (by["olx"]["status"], "/d/" in by["olx"]["url"]),
        "total_after_second_init": total_after_second_init,
    }
    expected = {
        "total": 3,
        "justjoin": ("applied", 1, ",b2b,"),
        "justjoin_malopolskie": True,
        "solidjobs": ("", True),
        "olx": ("rejected", False),
        "total_after_second_init": 3,
    }
    assert result == expected


class _Response:
    def __init__(self, code, url, text="", history=()):
        self.status_code, self.url, self.text, self.history = code, url, text, list(history)
        self.headers = {"content-type": "text/html"}


class _Session:
    def __init__(self, r): self.r = r
    def get(self, *a, **k): return self.r


def test_alive_check():
    u = "https://www.pracuj.pl/praca/x,oferta,1"

    def state(response):
        return alive.check_one(_Session(response), "pracuj", u)["state"]

    result = {
        "404": state(_Response(404, u)),
        "redirect_to_list": state(_Response(200, "https://www.pracuj.pl/praca", "<p>lista</p>", [1])),
        "429": state(_Response(429, u)),
        "expired_text": state(_Response(200, u, "<h1>Ta oferta wygasła</h1>")),
    }
    expected = {"404": "dead", "redirect_to_list": "dead", "429": "unknown", "expired_text": "dead"}
    assert result == expected


def test_alive_ignores_expired_text_in_scripts():
    """The text "Oferta wygasła" inside a Next.js script must not mark an active offer as dead."""
    u = "https://www.pracuj.pl/praca/x,oferta,1"
    page = ('<script>var t={"x":"Oferta wygasła"}</script><p>Wymagamy: Python, SQL. '
            'Min. 2 lata doświadczenia</p>')

    ok = alive.check_one(_Session(_Response(200, u, page)), "pracuj", u)

    result = (ok["state"], ok["req_years"], {"Python", "SQL"} <= set(ok["skills"]))
    expected = ("ok", 2.0, True)
    assert result == expected


def test_fit_and_keywords():
    p = fit.normalize_profiles([{"name": "Data", "skills": ["python", "SQL", "Power BI"], "roles": ["Data Engineer"],
                                 "years": 1, "level": "junior"}])[0]
    good = {"title": "Junior Data Engineer", "tags": "Python, SQL, Airflow", "level": "junior"}
    bad = {"title": "Senior Java Developer", "tags": "Java, Spring, Kafka", "level": "senior", "req_years": 6}

    g, b = fit.score(good, p), fit.score(bad, p)
    merged = merge_keywords(["Data Engineer", "SQL"], ["Data Engineer|Inżynier danych", "Data Science|Data Scientist", "SQL"])

    result = {
        "good_high": g["score"] >= 75,
        "bad_low": b["score"] <= 15,
        "airflow_missing": "Airflow" in g["missing"],
        "profiles_capped": (len(fit.normalize_profiles([{}] * 25)), fit.MAX_PROFILES),
        "merged": merged,
        "merged_match": detect.match_keywords("Data Scientist (Python)", merged),
    }
    expected = {
        "good_high": True,
        "bad_low": True,
        "airflow_missing": True,
        "profiles_capped": (20, 20),
        "merged": ["Data Engineer|Inżynier danych", "SQL", "Data Science|Data Scientist"],
        "merged_match": ["Data Science"],
    }
    assert result == expected


def test_olx_api_variants():
    x = {"title": "Analityk", "url": "https://www.olx.pl/d/oferta/praca/analityk-CID4-ID2.html",
         "created_time": "2026-10-01T10:00:00+02:00", "last_refresh_time": "2026-11-10T10:00:00+01:00",
         "location": {"city": {"name": "Kielce"}},
         "params": [{"key": "agreement", "value": [{"label": "Umowa o pracę"}, {"label": "Umowa zlecenie"}]}]}

    o = Olx.parse(x)

    result = (o.published_at[:10], o.contracts)
    expected = ("2026-10-01", ["uop", "zlecenie"])
    assert result == expected


if __name__ == "__main__":
    fails = 0
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            try:
                fn()
                print("OK  ", name)
            except Exception as e:
                fails += 1
                import traceback; traceback.print_exc()
                print("FAIL", name, e)
    sys.exit(1 if fails else 0)


@pytest.mark.parametrize("source, start, final, expected", [
    ("pracapl", "https://www.praca.pl/analityk_11700001.html", "https://www.praca.pl/s-analityk.html", True),
    ("pracapl", "https://www.praca.pl/analityk_11700001.html", "https://www.praca.pl/analityk_11700001.html?x=1", False),
    ("infopraca", "https://www.infopraca.pl/praca/analityk/lodz/1834", "https://www.infopraca.pl/praca?q=x", True),
    ("infopraca", "https://www.infopraca.pl/praca/analityk/lodz/1834", "https://www.infopraca.pl/praca/analityk-2/lodz/1834",
     False),
    ("aplikuj", "https://www.aplikuj.pl/oferta/3400001/analityk", "https://www.aplikuj.pl/praca/analityk", True),
    ("aplikuj", "https://www.aplikuj.pl/oferta/3400001/analityk", "https://www.aplikuj.pl/oferta/3400001/analityk-x",
     False),
    ("gowork", "https://www.gowork.pl/oferta/analityk,7J8fRskKA4BqO3j4yELy8m,warszawa",
     "https://www.gowork.pl/praca/analityk;st", True),
    ("gowork", "https://www.gowork.pl/oferta/analityk,7J8fRskKA4BqO3j4yELy8m,warszawa",
     "https://www.gowork.pl/oferta/analityk-2,7J8fRskKA4BqO3j4yELy8m,warszawa", False),
    ("jooble", "https://pl.jooble.org/desc/-100", "https://pl.jooble.org/SearchResult?ukw=analityk", True),
    ("jooble", "https://pl.jooble.org/desc/-100", "https://pl.jooble.org/desc/-100?ckey=x", False),
])
def test_a_redirect_from_an_offer_to_a_list_means_it_was_taken_down(source, start, final, expected):
    result = alive._redirected_away(source, start, final)

    assert result == expected


def test_found_skills_can_be_changed_without_affecting_the_next_call():
    first = skills.extract("Python and SQL developer")
    first.append("Cobol")

    result = skills.extract("Python and SQL developer")

    expected = ["SQL", "Python"]
    assert result == expected
