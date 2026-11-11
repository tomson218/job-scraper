"""Testy offline parserów i bazy (bez internetu): python -m pytest -q  lub  python tests/test_parsers.py"""
import json
import os
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from scraper import db, models, geo, fit, skills, alive
from scraper.config import merge_keywords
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


def test_geo_and_contracts():
    assert geo.voivodeships("Kraków, Kielce") == ["malopolskie", "swietokrzyskie"]
    assert geo.voivodeships("powiat jędrzejowski") == ["swietokrzyskie"]
    assert geo.voivodeships("Tomaszów Mazowiecki") == ["lodzkie"]
    assert geo.voivodeships("Warsaw, Mazowieckie, Poland") == ["mazowieckie"]
    assert geo.voivodeships(".NET") == [] and not geo.looks_like_location("Python")
    assert models.detect_contracts("UoP | B2B") == ["uop", "b2b"]
    assert models.detect_contracts("MANDATE_CONTRACT") == ["zlecenie"]
    assert models.detect_contracts("Pełny etat") == []
    row = models.Offer("olx", "Analityk", "https://m.olx.pl/d/oferta/praca/x-CID4-ID1.html#abc;promoted",
                       location="Jędrzejów, Świętokrzyskie", tags=["Umowa o pracę"]).finalize().to_row()
    assert row["url"] == "https://www.olx.pl/oferta/praca/x-CID4-ID1.html"
    assert row["voivodeship"] == ",swietokrzyskie," and row["contract"] == ",uop,"


def test_solidjobs_lines():
    page = """<ul><li><a href="/offer/9/dev"><h3>Programista .NET</h3></a>
      <div>Asseco Poland S.A.</div><div>.NET</div><div>Python</div><div>Rzeszów</div></li></ul>"""
    [o] = offers_from_links(soup_links(page, "https://solid.jobs"), "solidjobs", r"/offer/")
    assert o.company == "Asseco Poland S.A." and o.location == "Rzeszów" and ".NET" in o.tags


def _fresh_db():
    db.DB_PATH = Path(tempfile.mkdtemp()) / "t.db"
    db.init()


def test_variants_collapsed():
    _fresh_db()
    a = models.Offer("justjoin", "Data Engineer", "https://j/1", company="Sii Polska", location="Kraków, Gdańsk, Łódź").finalize()
    b = models.Offer("justjoin", "Data Engineer", "https://j/2", company="Sii Polska", location="Gdańsk, Łódź, Kraków").finalize()
    c = models.Offer("justjoin", "Data Engineer", "https://j/3", company="Sii Polska", location="Łódź, Wrocław").finalize()
    assert db.upsert([a, b, c]) == 1
    rows, total = db.query_offers(status="all")
    assert total == 1 and rows[0]["variants"] == 2
    assert set(geo.voivodeships(rows[0]["location"])) == {"malopolskie", "pomorskie", "lodzkie", "dolnoslaskie"}
    assert db.upsert([b]) == 0


def test_filters():
    _fresh_db()
    offers = [
        models.Offer("pracuj", "Junior SQL", "https://p/1", company="A", location="Kielce", tags=["umowa o pracę"]),
        models.Offer("pracuj", "Senior Dev", "https://p/2", company="B", location="Gdańsk", tags=["kontrakt B2B"]),
        models.Offer("pracuj", "Analityk", "https://p/3", company="C", location="Zdalnie", remote=True, tags=["B2B", "UoP"]),
    ]
    db.upsert([o.finalize() for o in offers])
    q = lambda **kw: {r["company"] for r in db.query_offers(status="all", **kw)[0]}
    assert q(contracts=["uop"]) == {"A", "C"}
    assert q(hide_b2b_only=True) == {"A", "C"}
    assert q(voivodeships=["swietokrzyskie"]) == {"A"}
    assert q(voivodeships=["swietokrzyskie"], with_remote=True) == {"A", "C"}
    assert q(max_level=1) == {"A", "C"} and q(max_level=1, level_unknown=False) == {"A"}
    uids = [r["uid"] for r in db.query_offers(status="all")[0]]
    assert db.update_many(uids, starred=1) == 3 and db.stats()["starred"] == 3
    db.save_alive(uids[0], "dead", "HTTP 404")
    assert db.query_offers(status="all", hide_dead=True)[1] == 2


def test_migration_from_v1():
    import sqlite3
    path = Path(tempfile.mkdtemp()) / "old.db"
    con = sqlite3.connect(path)
    con.executescript(db.SCHEMA)          # stary schemat, bez nowych kolumn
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
    rows, total = db.query_offers(status="all")
    by = {r["source"]: r for r in rows}
    assert total == 3
    assert by["justjoin"]["status"] == "applied" and by["justjoin"]["variants"] == 1   # zostaje kopia z Twoim statusem
    assert by["justjoin"]["contract"] == ",b2b," and "malopolskie" in by["justjoin"]["voivodeship"]
    assert by["solidjobs"]["location"] == "" and ".NET" in by["solidjobs"]["tags"]
    assert by["olx"]["status"] == "rejected" and "/d/" not in by["olx"]["url"]
    db.init()                               # druga migracja nic nie psuje
    assert db.query_offers(status="all")[1] == 3


def test_alive_check():
    class R:
        def __init__(self, code, url, text="", history=()):
            self.status_code, self.url, self.text, self.history = code, url, text, list(history)
            self.headers = {"content-type": "text/html"}

    class S:
        def __init__(self, r): self.r = r
        def get(self, *a, **k): return self.r

    u = "https://www.pracuj.pl/praca/x,oferta,1"
    assert alive.check_one(S(R(404, u)), "pracuj", u)["state"] == "dead"
    assert alive.check_one(S(R(200, "https://www.pracuj.pl/praca", "<p>lista</p>", [1])), "pracuj", u)["state"] == "dead"
    assert alive.check_one(S(R(429, u)), "pracuj", u)["state"] == "unknown"
    assert alive.check_one(S(R(200, u, "<h1>Ta oferta wygasła</h1>")), "pracuj", u)["state"] == "dead"
    # "Oferta wygasła" jako tłumaczenie w skrypcie Next.js nie może oznaczyć aktywnej oferty
    ok = alive.check_one(S(R(200, u, '<script>var t={"x":"Oferta wygasła"}</script><p>Wymagamy: Python, SQL. '
                                     'Min. 2 lata doświadczenia</p>')), "pracuj", u)
    assert ok["state"] == "ok" and ok["req_years"] == 2.0 and {"Python", "SQL"} <= set(ok["skills"])


def test_fit_and_keywords():
    p = fit.normalize_profiles([{"name": "Data", "skills": ["python", "SQL", "Power BI"], "roles": ["Data Engineer"],
                                 "years": 1, "level": "junior"}])[0]
    good = {"title": "Junior Data Engineer", "tags": "Python, SQL, Airflow", "level": "junior"}
    bad = {"title": "Senior Java Developer", "tags": "Java, Spring, Kafka", "level": "senior", "req_years": 6}
    g, b = fit.score(good, p), fit.score(bad, p)
    assert g["score"] >= 75 and b["score"] <= 15 and "Airflow" in g["missing"], (g, b)
    assert len(fit.normalize_profiles([{}] * 25)) == fit.MAX_PROFILES == 20
    merged = merge_keywords(["Data Engineer", "SQL"], ["Data Engineer|Inżynier danych", "Data Science|Data Scientist", "SQL"])
    assert merged == ["Data Engineer|Inżynier danych", "SQL", "Data Science|Data Scientist"]
    assert models.match_keywords("Data Scientist (Python)", merged) == ["Data Science"]


def test_olx_api_variants():
    x = {"title": "Analityk", "url": "https://www.olx.pl/d/oferta/praca/analityk-CID4-ID2.html",
         "created_time": "2026-10-01T10:00:00+02:00", "last_refresh_time": "2026-11-10T10:00:00+01:00",
         "location": {"city": {"name": "Kielce"}},
         "params": [{"key": "agreement", "value": [{"label": "Umowa o pracę"}, {"label": "Umowa zlecenie"}]}]}
    o = Olx.parse(x)
    assert o.published_at.startswith("2026-10-01") and o.contracts == ["uop", "zlecenie"]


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
