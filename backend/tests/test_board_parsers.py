"""Offline tests of the job board parsers (saved API answers and pages, no internet)."""
import json

from scraper.parsing import salary
from scraper.web.generic import offers_from_links, soup_links
from scraper.sources.justjoin import JustJoin
from scraper.sources.nofluffjobs import NoFluffJobs
from scraper.sources.olx import Olx
from scraper.sources.linkedin import LinkedIn
from scraper.sources.pracuj import Pracuj
from scraper.sources.theprotocol import TheProtocol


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


def test_solidjobs_lines():
    page = """<ul><li><a href="/offer/9/dev"><h3>Programista .NET</h3></a>
      <div>Asseco Poland S.A.</div><div>.NET</div><div>Python</div><div>Rzeszów</div></li></ul>"""

    [o] = offers_from_links(soup_links(page, "https://solid.jobs"), "solidjobs", r"/offer/")

    result = (o.company, o.location, ".NET" in o.tags)
    expected = ("Asseco Poland S.A.", "Rzeszów", True)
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
