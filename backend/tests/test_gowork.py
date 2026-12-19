"""GoWork.pl adapter: the search URL, the offer cards and the switch to the browser (scraper/sources/gowork.py)."""
from __future__ import annotations

import pytest

from conftest import USER

from scraper.settings import config, settings_store
from scraper.sources import BY_KEY
from scraper.sources.base import Context
from scraper.sources.gowork import GoWork, parse_html, search_url
from scraper.web.net import Blocked

# three cards laid out like the real list (the class names are made up on purpose – the parser must not need them):
# a hybrid UoP offer with a salary, several places and a level; a remote B2B one with a badge; a full-time one
PAGE = """
<main><section>
  <div class="x1">
    <div class="x2"><img alt="logo"><a class="t" href="/oferta/analityk-danych-(m-k-n),7J8fRskKA4BqO3j4yELy8m,warszawa">
      <h2>Analityk danych (m/k/n)</h2></a></div>
    <a href="https://www.gowork.pl/opinie_czytaj,953280">Gamma Sp. z o.o.</a>
    <div><span>Warszawa + 8 lokalizacji</span></div>
    <ul><li>umowa o pracę</li><li>pełny etat</li><li>hybrydowa</li><li>specjalista (mid / regular)</li>
        <li>rekrutacja zdalna</li><li>8 500 - 15 000 zł/msc</li></ul>
    <p>Opublikowano: 14.12.2026</p><button>Dodaj do aplikowania</button>
  </div>
  <div class="x1">
    <a href="https://www.gowork.pl/oferta/data-analyst,0Xezlp21vwHDFPr06oUJiE,krakow">Data Analyst</a>
    <span>Nowa</span>
    <a href="/opinie_czytaj,12">Delta IT</a>
    <span>Kraków</span>
    <span>kontrakt b2b</span><span>zdalna</span>
  </div>
  <div class="x1">
    <a href="/oferta/mlodszy-analityk,16LCdYaRiucda22rHHUqGg,lodz">Młodszy analityk</a>
    <a href="/opinie_czytaj,13">Epsilon</a>
    <span>Łódź</span><span>pełny etat</span><span>stacjonarna</span>
  </div>
  <a href="/praca/analityk-danych;st/2;pg">2</a>
</section></main>
"""


@pytest.mark.parametrize("term, page, expected", [
    ("Analityk danych", 1, "https://www.gowork.pl/praca/analityk-danych;st"),
    ("Księgowa", 3, "https://www.gowork.pl/praca/ksiegowa;st/3;pg"),
])
def test_a_phrase_opens_its_search_page(term, page, expected):
    result = search_url(term, page)

    assert result == expected


def test_cards_are_read_from_offer_links_with_company_place_labels_and_salary():
    offers = [o.finalize() for o in parse_html(PAGE)]

    result = [(o.title, o.company, o.location, o.url, o.remote, o.work_mode, o.contracts, o.employment, o.level,
               o.salary_min, o.salary_max, o.salary_currency, o.published_at) for o in offers]
    expected = [
        ("Analityk danych (m/k/n)", "Gamma Sp. z o.o.", "Warszawa",
         "https://www.gowork.pl/oferta/analityk-danych-(m-k-n),7J8fRskKA4BqO3j4yELy8m,warszawa",
         False, "hybrid", ["uop"], ["full"], "mid", 8500.0, 15000.0, "PLN", "2026-12-14"),
        ("Data Analyst", "Delta IT", "Kraków", "https://www.gowork.pl/oferta/data-analyst,0Xezlp21vwHDFPr06oUJiE,krakow",
         True, "remote", ["b2b"], [], "", None, None, "", ""),
        ("Młodszy analityk", "Epsilon", "Łódź",
         "https://www.gowork.pl/oferta/mlodszy-analityk,16LCdYaRiucda22rHHUqGg,lodz",
         False, "office", [], ["full"], "junior", None, None, "", ""),
    ]
    assert result == expected


def test_the_same_offer_twice_on_a_page_is_one_result():
    result = len(parse_html(PAGE + PAGE))

    expected = 3
    assert result == expected


class FakeResponse:
    def __init__(self, text: str):
        self.text = text


class FakeHttp:
    def __init__(self, answers: list):
        self.answers = list(answers)
        self.urls: list[str] = []

    def get(self, url, **_kwargs):
        self.urls.append(url)
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return FakeResponse(answer)


class FakeBrowser:
    def __init__(self, html: str, blocked: bool = False):
        self.html, self.blocked = html, blocked
        self.urls: list[str] = []

    def render(self, url, **_kwargs):
        self.urls.append(url)
        return {"html": self.html, "links": [], "json": [], "blocked": self.blocked}

    def close(self):
        pass


def adapter(answers: list, browser: FakeBrowser | None = None, max_pages: int = 3) -> GoWork:
    cfg = {**settings_store.load(USER), "max_pages": max_pages}
    ctx = Context(cfg, lambda _m: None, lambda: False)
    ctx.http = FakeHttp(answers)
    ctx._browser = browser
    return GoWork(ctx)


def test_search_stops_at_the_first_page_without_new_offers():
    gowork = adapter([PAGE, PAGE])

    offers = gowork.search("Analityk danych")

    result = (len(offers), gowork.ctx.http.urls)
    expected = (3, ["https://www.gowork.pl/praca/analityk-danych;st", "https://www.gowork.pl/praca/analityk-danych;st/2;pg"])
    assert result == expected


def test_a_refused_request_is_repeated_in_the_browser():
    browser = FakeBrowser(PAGE)
    gowork = adapter([Blocked("Anti-bot protection"), ""], browser)

    offers = gowork.search("Analityk danych")

    result = (len(offers), browser.urls)
    expected = (3, ["https://www.gowork.pl/praca/analityk-danych;st"])
    assert result == expected


def test_a_verification_screen_in_the_browser_is_reported():
    gowork = adapter([Blocked("Anti-bot protection")], FakeBrowser("", blocked=True))

    with pytest.raises(Blocked):
        gowork.search("Analityk danych")


def test_the_board_is_registered_and_enabled_by_default():
    result = (BY_KEY["gowork"].name, config.default_config()["sources"]["gowork"])
    expected = ("GoWork.pl", {"enabled": True, "name": "GoWork.pl", "strict_title_match": True})
    assert result == expected
