"""aplikuj.pl adapter: the keyword page URL and its offer cards (scraper/sources/aplikuj.py)."""
from __future__ import annotations

import pytest

from scraper.sources import BY_KEY
from scraper.sources.aplikuj import keyword_url, parse_html

# three cards in the markup of the real page (trimmed): hybrid temp work with a salary, remote B2B, no link
PAGE = """
<ul>
  <li class="offer-card">
    <h3><a class="offer-title" title="Junior Marketing Specialist (M/K)"
           href="https://www.aplikuj.pl/oferta/3400001/junior-marketing-specialist">Junior Marketing Specialist (M/K)</a></h3>
    <div><a class="text-sm" href="https://www.aplikuj.pl/pracodawca/1/epsilon" title="Epsilon">Epsilon</a></div>
    <ul class="offer-card-labels-list">
      <li class="offer-card-labels-list-item offer-card-labels-list-item--workPlace"><span>Warszawa</span></li>
      <li class="offer-card-labels-list-item offer-card-labels-list-item--employmentType">umowa o pracę tymczasową</li>
      <li class="offer-card-labels-list-item offer-card-labels-list-item--hybridWork">praca hybrydowa</li>
      <li class="offer-card-labels-list-item offer-card-labels-list-item--salary">6 500-7 500 zł brutto / mies.</li>
    </ul>
  </li>
  <li class="offer-card">
    <h3><a class="offer-title" href="/oferta/3400002/specjalista-seo">Specjalista SEO</a></h3>
    <div><a href="https://www.aplikuj.pl/pracodawca/2/zeta">Zeta</a></div>
    <ul class="offer-card-labels-list">
      <li class="offer-card-labels-list-item offer-card-labels-list-item--workPlace"><span>praca zdalna</span></li>
      <li class="offer-card-labels-list-item offer-card-labels-list-item--employmentType">kontrakt B2B</li>
    </ul>
  </li>
  <li class="offer-card"><h3>an ad without a link</h3></li>
</ul>
"""


@pytest.mark.parametrize("term, expected", [
    ("Analityk danych", "https://www.aplikuj.pl/praca/analityk-danych"),
    ("Księgowa", "https://www.aplikuj.pl/praca/ksiegowa"),
])
def test_a_phrase_opens_its_keyword_page(term, expected):
    result = keyword_url(term)

    assert result == expected


def test_cards_are_read_with_place_contract_work_mode_and_salary():
    offers = [o.finalize() for o in parse_html(PAGE)]

    result = [(o.title, o.company, o.location, o.url, o.remote, o.work_mode, o.contracts, o.employment,
               o.salary_min, o.salary_max, o.salary_currency, o.salary_period) for o in offers]
    expected = [
        ("Junior Marketing Specialist (M/K)", "Epsilon", "Warszawa",
         "https://www.aplikuj.pl/oferta/3400001/junior-marketing-specialist",
         False, "hybrid", ["uop"], ["temp"], 6500.0, 7500.0, "PLN", "month"),
        ("Specjalista SEO", "Zeta", "", "https://www.aplikuj.pl/oferta/3400002/specjalista-seo",
         True, "remote", ["b2b"], [], None, None, "", ""),
    ]
    assert result == expected


def test_the_board_is_registered_and_enabled_by_default():
    from scraper.settings import config

    result = (BY_KEY["aplikuj"].name, config.default_config()["sources"]["aplikuj"])
    expected = ("aplikuj.pl", {"enabled": True, "name": "aplikuj.pl", "strict_title_match": True})  # loose page
    assert result == expected
