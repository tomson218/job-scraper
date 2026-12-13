"""infopraca.pl adapter: the result cards (scraper/sources/infopraca.py)."""
from __future__ import annotations

from scraper.sources import BY_KEY
from scraper.sources.infopraca import parse_html

# three cards in the markup of the real page (trimmed): part time with a salary, remote B2B, and a card without a link
PAGE = """
<article class="job-card">
  <div class="job-card__info">
    <p class="job-card__company">Gamma Sp. z o.o.</p>
    <h3 class="job-card__title">
      <a class="job-card__title-link" href="/praca/mlodszy-analityk-ds-logistyki/lodz/18340773">
        Młodszy Analityk ds. Logistyki (m/k)</a>
    </h3>
  </div>
  <div class="job-card__meta">
    <span class="job-card__meta-item">Łódź, łódzkie</span>
    <span class="job-card__meta-item">Niepełny etat</span>
    <span class="job-card__meta-item">4 806PLN - 5 500PLN / Miesięcznie (Brutto)</span>
  </div>
  <p class="job-card__description">Zatrudnienie w ramach umowy o pracę, niepełny wymiar etatu.</p>
</article>
<article class="job-card">
  <p class="job-card__company">Delta IT</p>
  <a class="job-card__title-link" href="https://www.infopraca.pl/praca/analityk-danych/warszawa/18340774">
    Analityk danych</a>
  <div class="job-card__meta">
    <span class="job-card__meta-item">Warszawa, mazowieckie</span>
    <span class="job-card__meta-item">Pełny etat</span>
  </div>
  <p class="job-card__description">Współpraca B2B, praca w pełni zdalna.</p>
</article>
<article class="job-card"><p class="job-card__company">No link</p></article>
"""


def test_cards_are_read_with_location_working_time_salary_contract_and_remote():
    offers = [o.finalize() for o in parse_html(PAGE)]

    result = [(o.title, o.company, o.location, o.url, o.remote, o.contracts, o.employment,
               o.salary_min, o.salary_max, o.salary_currency, o.salary_period) for o in offers]
    expected = [
        ("Młodszy Analityk ds. Logistyki (m/k)", "Gamma Sp. z o.o.", "Łódź, łódzkie",
         "https://www.infopraca.pl/praca/mlodszy-analityk-ds-logistyki/lodz/18340773",
         False, ["uop"], ["part"], 4806.0, 5500.0, "PLN", "month"),
        ("Analityk danych", "Delta IT", "Warszawa, mazowieckie",
         "https://www.infopraca.pl/praca/analityk-danych/warszawa/18340774",
         True, ["b2b"], ["full"], None, None, "", ""),
    ]
    assert result == expected


def test_the_same_offer_twice_on_a_page_is_one_result():
    result = len(parse_html(PAGE + PAGE))

    expected = 2
    assert result == expected


def test_the_board_is_registered_and_enabled_by_default():
    from scraper.settings import config

    result = (BY_KEY["infopraca"].name, config.default_config()["sources"]["infopraca"])
    expected = ("infopraca.pl", {"enabled": True, "name": "infopraca.pl", "strict_title_match": True})  # loose search
    assert result == expected
