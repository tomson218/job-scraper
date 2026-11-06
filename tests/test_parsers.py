"""Testy offline parserów i bazy (bez internetu): python -m pytest -q  lub  python tests/test_parsers.py"""
import json
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from scraper import db, models
from scraper.generic import offers_from_links, soup_links, offers_from_json
from scraper.sources.justjoin import JustJoin
from scraper.sources.nofluffjobs import NoFluffJobs
from scraper.sources.olx import Olx
from scraper.sources.linkedin import LinkedIn
from scraper.sources.pracuj import Pracuj
from scraper.sources.theprotocol import TheProtocol

KW = ["Data Engineer", "Python Developer|Python", "C#|.NET", "SQL", "Node.js|NodeJS|Node", "Excel",
      "Frontend|Front-end|Front End", "Bazy danych|Database|Baz danych|DBA"]


def test_keywords():
    assert models.match_keywords("Junior C# Developer", KW) == ["C#"]
    assert models.match_keywords("Senior .NET Engineer", KW) == ["C#"]
    assert "SQL" in models.match_keywords("Analityk SQL / Excel", KW)
    assert "Excel" in models.match_keywords("Analityk SQL / Excel", KW)
    assert models.match_keywords("Pythonista wanted", KW) == []          # całe słowa
    assert models.match_keywords("Front-end Developer (React)", KW) == ["Frontend"]
    assert models.match_keywords("Administrator baz danych", KW) == ["Bazy danych"]
    assert models.match_keywords("Backend Node.js Dev", KW) == ["Node.js"]


def test_levels_salary():
    assert models.detect_level("Młodszy Analityk Danych") == "junior"
    assert models.detect_level("Stażysta w dziale IT") == "junior"
    assert models.detect_level("Senior Data Engineer") == "senior"
    assert models.parse_salary_text("12 000–18 000 zł brutto / mies.") == (12000, 18000, "PLN", "month")
    assert models.parse_salary_text("150 - 180 PLN / godz.")[3] == "hour"
    o = models.Offer("x", "t", "u", salary_min=100, salary_max=120, salary_period="hour")
    assert o.monthly_range() == (16800, 20160)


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
    assert o.url == "https://justjoin.it/job-offer/acme-data-engineer-krakow"
    assert o.location == "Kraków, Kielce" and o.level == "junior"
    assert (o.salary_min, o.salary_max, o.salary_period) == (100, 120, "hour")
    assert "Python" in o.tags


def test_nofluff():
    p = {"id": "x", "name": "Firma", "title": "Junior Python Developer", "url": "junior-python-firma-remote",
         "location": {"places": [{"city": "Remote"}, {"city": "Warszawa"}], "fullyRemote": True},
         "salary": {"from": 8000, "to": 11000, "currency": "PLN", "type": "b2b"},
         "seniority": ["Junior"], "posted": 1762300000000, "technology": "Python", "category": "backend"}
    o = NoFluffJobs.parse(p)
    assert o.url.endswith("/pl/job/junior-python-firma-remote") and o.remote and o.level == "junior"
    assert o.location == "Zdalnie, Warszawa" and o.published_at.startswith("2025")


def test_olx():
    x = {"title": "Analityk Excel", "url": "https://www.olx.pl/oferta/praca/analityk-CID4-ID1.html",
         "created_time": "2026-11-01T10:00:00+01:00", "location": {"city": {"name": "Kielce"}, "region": {"name": "Świętokrzyskie"}},
         "params": [{"key": "salary", "value": {"from": 5000, "to": 6500, "currency": "PLN", "type": "monthly"}},
                    {"key": "workplace", "value": {"label": "Praca zdalna"}}],
         "user": {"name": "Jan", "company_name": "Biuro XYZ"}}
    o = Olx.parse(x)
    assert o.company == "Biuro XYZ" and o.remote and o.salary_min == 5000 and o.location.startswith("Kielce")


def test_linkedin():
    html = """<li><div class="base-card" data-entity-urn="urn:li:jobPosting:1">
      <a class="base-card__full-link" href="https://pl.linkedin.com/jobs/view/data-analyst-at-x-1?refId=abc&trk=y"></a>
      <h3 class="base-search-card__title"> Data Analyst </h3><h4 class="base-search-card__subtitle"><a>X Sp. z o.o.</a></h4>
      <span class="job-search-card__location">Kraków, Małopolskie</span><time datetime="2026-11-03">2 days ago</time></div></li>"""
    [o] = LinkedIn.parse(html)
    assert o.url == "https://pl.linkedin.com/jobs/view/data-analyst-at-x-1" and o.company == "X Sp. z o.o."


def test_pracuj_next_data():
    data = {"props": {"pageProps": {"dehydratedState": {"queries": [{"state": {"data": {"groupedOffers": [
        {"jobTitle": "Młodszy Specjalista SQL", "companyName": "Bank", "salaryDisplayText": "7 000–9 000 zł brutto / mies.",
         "lastPublicated": "2026-11-04T08:00:00Z", "workModes": ["hybrid", "home-office"],
         "offers": [{"offerAbsoluteUri": "https://www.pracuj.pl/praca/mlodszy-specjalista-sql-kielce,oferta,1004?s=1",
                     "displayWorkplace": "Kielce"}]}]}}}]}}}}
    html = f'<html><script id="__NEXT_DATA__" type="application/json">{json.dumps(data)}</script></html>'
    p = Pracuj.__new__(Pracuj)
    [o] = p.parse_html(html)
    assert o.url == "https://www.pracuj.pl/praca/mlodszy-specjalista-sql-kielce,oferta,1004"
    assert o.salary_min == 7000 and o.level == "junior" and o.remote


def test_theprotocol_and_links():
    data = {"props": {"pageProps": {"offersResponse": {"offers": [
        {"title": "Junior Frontend Developer", "offerUrlName": "junior-frontend-developer-acme-krakow,oferta,abc",
         "employer": {"name": "Acme"}, "workplace": [{"location": "Kraków"}], "workModes": ["remote"],
         "salary": {"from": 7000, "to": 9000, "currencySymbol": "zł", "timeUnit": "month"}}]}}}}
    html = f'<script id="__NEXT_DATA__">{json.dumps(data)}</script>'
    t = TheProtocol.__new__(TheProtocol)
    t.key = "theprotocol"
    [o] = t.parse_html(html)
    assert o.company == "Acme" and o.remote and o.salary_max == 9000

    page = """<ul><li><a href="/offer/123/junior-sql-dev"><h3>Junior SQL Developer</h3></a>
      <div>Firma ABC</div><div>Kielce</div><div>6 000 - 8 000 PLN</div></li>
      <li><a href="/o-nas">O nas</a></li></ul>"""
    [o] = offers_from_links(soup_links(page, "https://solid.jobs"), "solidjobs", r"/offer/")
    assert o.title == "Junior SQL Developer" and o.url == "https://solid.jobs/offer/123/junior-sql-dev"


def test_db_roundtrip():
    tmp = Path(tempfile.mkdtemp()) / "t.db"
    db.DB_PATH = tmp
    db.init()
    o1 = models.Offer("justjoin", "Data Engineer", "https://a/1", company="ACME Sp. z o.o.", keywords=["Data Engineer"]).finalize()
    o2 = models.Offer("pracuj", "Data Engineer (K/M/X)", "https://b/2", company="ACME", keywords=["SQL"]).finalize()
    assert db.upsert([o1, o2]) == 2
    assert db.upsert([o1]) == 0
    rows, total = db.query_offers(status="all")
    assert total == 2 and rows[0]["also_on"], "duplikat między portalami powinien być wykryty"
    db.update_offer(o1.uid, status="applied", starred=1)
    rows, total = db.query_offers(status="applied")
    assert total == 1 and rows[0]["starred"] == 1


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
