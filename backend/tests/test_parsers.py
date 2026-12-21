"""Offline tests of the text parsers: phrases, levels, salaries, regions, contracts, CV fit, online check."""
import pytest

from scraper.parsing import detect, salary
from scraper.parsing import models, geo, skills
from scraper.cv import fit
from scraper.jobs import alive, alive_page
from scraper.settings.config import merge_keywords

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
    result = alive_page.redirected_away(source, start, final)

    assert result == expected


def test_found_skills_can_be_changed_without_affecting_the_next_call():
    first = skills.extract("Python and SQL developer")
    first.append("Cobol")

    result = skills.extract("Python and SQL developer")

    expected = ["SQL", "Python"]
    assert result == expected
