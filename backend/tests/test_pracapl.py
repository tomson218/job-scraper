"""praca.pl adapter: search URLs and the result list (scraper/sources/pracapl.py)."""
from __future__ import annotations

import pytest

from scraper.sources import BY_KEY
from scraper.sources.pracapl import parse_html, search_url

# two results in the markup of the real page (trimmed): one with a salary, one in several cities
PAGE = """
<ul class="listing-v2__list">
  <li class="listing-v2__item" data-ad-id="1">
    <h3 class="listing-v2__heading">
      <a class="listing-v2__title" href="https://www.praca.pl/analityk-danych_11700001.html#abc"
         title="Młodszy Analityk Danych">Młodszy Analityk Danych</a>
    </h3>
    <p class="listing-v2__origin">
      <span class="listing-v2__company"><a class="listing-v2__employer" href="#">Alfa S.A.</a></span>
      <span class="listing-v2__location" title="Polska, małopolskie, Kraków">Kraków</span>
    </p>
    <ul class="listing-v2__tags">
      <li class="listing-v2__tag listing-v2__tag--salary"><span>7 000 - 9 000 zł brutto/mies.</span></li>
      <li class="listing-v2__tag listing-v2__tag--mode"><span>Zdalna</span></li>
      <li class="listing-v2__tag listing-v2__tag--neutral"><span>Umowa o pracę</span></li>
      <li class="listing-v2__tag listing-v2__tag--neutral"><span>Młodszy specjalista (junior) / specjalista (mid)</span></li>
      <li class="listing-v2__tag listing-v2__tag--neutral"><span>Część etatu</span></li>
    </ul>
  </li>
  <li class="listing-v2__item" data-ad-id="2">
    <h3><a class="listing-v2__title" href="/magazynier_11700002.html" title="Magazynier">Magazynier</a></h3>
    <p class="listing-v2__origin">
      <span class="listing-v2__company">Beta Logistics</span>
      <span class="listing-v2__location" title="Polska">kilka lokalizacji</span>
    </p>
    <ul class="listing-v2__tags">
      <li class="listing-v2__tag listing-v2__tag--mode"><span>Stacjonarna / Hybrydowa</span></li>
      <li class="listing-v2__tag listing-v2__tag--neutral"><span>Kontrakt B2B</span></li>
    </ul>
    <div class="listing-v2__regions">
      <a class="listing-v2__region-link"><span class="listing-v2__region-text">Kielce</span></a>
      <a class="listing-v2__region-link"><span class="listing-v2__region-text">Radom</span></a>
    </div>
  </li>
  <li class="listing-v2__item"><span>an ad without a link</span></li>
</ul>
"""


@pytest.mark.parametrize("term, page, expected", [
    ("Analityk danych", 1, "https://www.praca.pl/s-analityk-danych.html?p=Analityk%20danych"),
    ("Księgowa", 2, "https://www.praca.pl/s-ksiegowa_2.html?p=Ksi%C4%99gowa"),
    ("C#/.NET", 1, "https://www.praca.pl/s-c-net.html?p=C%23/.NET"),
])
def test_search_url_has_an_ascii_slug_and_the_phrase(term, page, expected):
    result = search_url(term, page)

    assert result == expected


def test_results_are_read_with_salary_mode_contract_level_and_working_time():
    first, second = [o.finalize() for o in parse_html(PAGE)]

    result = [(o.title, o.company, o.location, o.url, o.remote, o.work_mode, o.contracts, o.level, o.employment,
               o.salary_min, o.salary_max, o.salary_currency, o.salary_period) for o in (first, second)]
    expected = [
        ("Młodszy Analityk Danych", "Alfa S.A.", "Kraków", "https://www.praca.pl/analityk-danych_11700001.html",
         True, "remote", ["uop"], "junior", ["part"], 7000.0, 9000.0, "PLN", "month"),
        ("Magazynier", "Beta Logistics", "Kielce, Radom", "https://www.praca.pl/magazynier_11700002.html",
         False, "hybrid", ["b2b"], "", [], None, None, "", ""),
    ]
    assert result == expected


def test_the_board_is_registered_and_enabled_by_default():
    from scraper.settings import config

    result = (BY_KEY["pracapl"].name, config.default_config()["sources"]["pracapl"])
    expected = ("praca.pl", {"enabled": True, "name": "praca.pl", "strict_title_match": True})  # its search is loose
    assert result == expected
