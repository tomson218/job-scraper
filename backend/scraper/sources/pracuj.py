"""pracuj.pl – the results list is a Next.js page with data in __NEXT_DATA__.
Pracuj often puts up bot protection – then we switch to the browser."""
from urllib.parse import quote

from scraper.web.generic import offers_from_links
from scraper.web.generic_json import offers_from_json, walk
from scraper.parsing.models import Offer
from scraper.parsing.detect import normalize_level, work_mode_from
from scraper.parsing.salary import parse_salary_text
from scraper.parsing.textutil import iso
from scraper.web.net import Blocked, next_data
from .base import Source

LINK_RX = r"pracuj\.pl/praca/[^?#]*,oferta,\d+"


class Pracuj(Source):
    key = "pracuj"
    name = "pracuj.pl"

    def __init__(self, ctx):
        super().__init__(ctx)
        self._use_browser = False

    def search(self, term: str) -> list[Offer]:
        out: dict[str, Offer] = {}
        for page in range(1, self.max_pages + 1):
            got = self._page(_search_url(term, page))
            new = _new_offers(got, out)
            out.update(new)
            if is_last_page(got, new):
                break
        return list(out.values())

    def _page(self, url: str) -> list[Offer]:
        return self._http_page(url) or self._browser_page(url)

    def _http_page(self, url: str) -> list[Offer]:
        """Offers from the plain HTML; [] when there are none – from then on every page goes through the browser."""
        if self._use_browser:
            return []
        try:
            html = self.ctx.http.get(url).text
            offers = self.parse_html(html)
            if offers:
                return offers
        except Blocked as e:
            self.log(f"{e} – switching to the browser")
        self._use_browser = True
        return []

    def _browser_page(self, url: str) -> list[Offer]:
        res = self.ctx.browser.render(url, scrolls=3)
        if res["blocked"]:
            raise Blocked("pracuj.pl showed a verification screen – set \"headless\": false in Settings")
        offers = self.parse_html(res["html"]) or self._json_offers(res)
        return offers or offers_from_links(res["links"], self.key, LINK_RX)

    def _json_offers(self, res: dict) -> list[Offer]:
        """Offers from the JSON the page loaded."""
        return [o for j in res["json"] for o in offers_from_json(j["data"], self.key, _url_from_json)]

    def parse_html(self, html: str) -> list[Offer]:
        data = next_data(html)
        offers: dict[str, Offer] = {}
        if data:
            _add_unique(offers, self._grouped_offers(data) or offers_from_json(data, self.key, _url_from_json))
        if not offers:
            from scraper.web.generic import soup_links
            _add_unique(offers, offers_from_links(soup_links(html, "https://www.pracuj.pl"), self.key, LINK_RX))
        return list(offers.values())

    def _grouped_offers(self, data) -> list[Offer]:
        """One offer per group in __NEXT_DATA__ (a group = the same job in several cities)."""
        return [o for o in (self._grouped(g) for g in walk(data) if is_offer_group(g)) if o]

    @staticmethod
    def _grouped(g: dict):
        entries = _entries(g)
        first = _first_with_url(entries)
        if not first:
            return None
        o = Offer(source="pracuj", title=g.get("jobTitle") or "", url=first["offerAbsoluteUri"],
                  company=g.get("companyName") or "")
        o.location = _places(entries)
        _set_work_mode(o, g)
        _set_salary_text(o, g.get("salaryDisplayText") or "")
        o.level = _level(g)
        o.published_at = iso(g.get("lastPublicated") or g.get("publicationDate"))
        o.tags = _tags(g)
        return o.finalize()


def _url_from_json(d: dict, raw: str):
    if raw and ",oferta," in raw:
        return raw if raw.startswith("http") else f"https://www.pracuj.pl{raw}"
    return None


PAGE_SIZE = 20


def _search_url(term: str, page: int) -> str:
    return f"https://www.pracuj.pl/praca/{quote(term)};kw" + (f"?pn={page}" if page > 1 else "")


def _new_offers(got: list[Offer], out: dict[str, Offer]) -> dict[str, Offer]:
    return {o.url: o for o in got if o.url not in out}


def is_last_page(got: list[Offer], new: dict[str, Offer]) -> bool:
    """A short page, or one with nothing new (the board repeats the last page)."""
    return len(got) < PAGE_SIZE or not new


def _add_unique(offers: dict[str, Offer], found: list[Offer]) -> None:
    for o in found:
        offers.setdefault(o.url, o)


def is_offer_group(g: dict) -> bool:
    return "jobTitle" in g and isinstance(g.get("offers"), list) and bool(g["offers"])


def _entries(g: dict) -> list[dict]:
    """The group's offers (one per city)."""
    return [x for x in g["offers"] if isinstance(x, dict)]


def _first_with_url(entries: list[dict]) -> dict | None:
    return next((x for x in entries if x.get("offerAbsoluteUri")), None)


def _places(entries: list[dict]) -> str:
    places = [x.get("displayWorkplace") for x in entries if x.get("displayWorkplace")]
    return ", ".join(dict.fromkeys(places))[:120]


def _modes(g: dict) -> str:
    # workModes is e.g. ["Praca zdalna", "Praca hybrydowa (2 dni w tyg. stacjonarnie)", "Praca stacjonarna"]
    return " ".join(str(m) for m in (g.get("workModes") or [])).lower()


def is_remote(g: dict, modes: str) -> bool:
    return bool(g.get("isRemoteWorkAllowed")) or "home-office" in modes or "zdaln" in modes or "remote" in modes


def _set_work_mode(o: Offer, g: dict) -> None:
    modes = _modes(g)
    o.remote = is_remote(g, modes)
    o.work_mode = work_mode_from(modes, o.remote)


def _set_salary_text(o: Offer, sal: str) -> None:
    if sal:
        o.salary_text = sal
        o.salary_min, o.salary_max, o.salary_currency, o.salary_period = parse_salary_text(sal)


def _level(g: dict) -> str:
    return normalize_level(" ".join(str(x) for x in (g.get("positionLevels") or [])))


def _tags(g: dict) -> list[str]:
    technologies = [str(t) for t in (g.get("technologies") or [])][:12]
    return technologies + [str(t) for t in (g.get("typesOfContract") or [])][:3]
