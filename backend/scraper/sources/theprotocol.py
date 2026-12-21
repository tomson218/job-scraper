"""theprotocol.it (Grupa Pracuj) – a Next.js page; data from __NEXT_DATA__ or from links."""
from urllib.parse import quote

from scraper.web.generic import offers_from_links, soup_links
from scraper.web.generic_json import offers_from_json, walk
from scraper.parsing.models import Offer
from scraper.parsing.detect import normalize_level, work_mode_from
from scraper.parsing.salary import to_float
from scraper.parsing.textutil import iso
from scraper.web.net import Blocked, next_data
from .base import Source

LINK_RX = r"theprotocol\.it/szczegoly/praca/"


def _url(d: dict, raw: str):
    slug = d.get("offerUrlName") or d.get("urlName")
    if slug:
        return f"https://theprotocol.it/szczegoly/praca/{slug}"
    if raw and "/szczegoly/praca/" in raw:
        return raw if raw.startswith("http") else f"https://theprotocol.it{raw}"
    return None


class TheProtocol(Source):
    key = "theprotocol"
    name = "theprotocol.it"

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
            offers = self.parse_html(self.ctx.http.get(url).text)
            if offers:
                return offers
        except Blocked as e:
            self.log(f"{e} – switching to the browser")
        self._use_browser = True
        return []

    def _browser_page(self, url: str) -> list[Offer]:
        res = self.ctx.browser.render(url, scrolls=3)
        offers = self.parse_html(res["html"]) or self._json_offers(res)
        return offers or offers_from_links(res["links"], self.key, LINK_RX)

    def _json_offers(self, res: dict) -> list[Offer]:
        """Offers from the JSON the page loaded."""
        return [self._enrich(o, None) for j in res["json"] for o in offers_from_json(j["data"], self.key, _url)]

    def parse_html(self, html: str) -> list[Offer]:
        data = next_data(html)
        offers = self._next_data_offers(data) if data else []
        return offers or offers_from_links(soup_links(html, "https://theprotocol.it"), self.key, LINK_RX)

    def _next_data_offers(self, data) -> list[Offer]:
        offers = [self._enrich(_listed_offer(self.key, url, d), d) for url, d in _listed(data).items()]
        return offers or offers_from_json(data, self.key, _url, require_company=False)

    @staticmethod
    def _enrich(o: Offer, d):
        if d:
            _fill(o, d)
        return o.finalize()


def _name(v):
    if isinstance(v, dict):
        return v.get("name") or v.get("value") or ""
    return v if isinstance(v, str) else ""


PAGE_SIZE = 15
CONTRACT_KEYS = ("typesOfContracts", "typesOfContract", "contractTypes")


def _search_url(term: str, page: int) -> str:
    return f"https://theprotocol.it/filtry/{quote(term)};kw" + (f"?pageNumber={page}" if page > 1 else "")


def _new_offers(got: list[Offer], out: dict[str, Offer]) -> dict[str, Offer]:
    return {o.url: o for o in got if o.url not in out}


def is_last_page(got: list[Offer], new: dict[str, Offer]) -> bool:
    """A short page, or one with nothing new (the board repeats the last page)."""
    return len(got) < PAGE_SIZE or not new


def is_listed_offer(d: dict) -> bool:
    return bool(d.get("offerUrlName")) and bool(d.get("title"))


def _listed(data) -> dict[str, dict]:
    """{offer URL: its data} from __NEXT_DATA__."""
    return {(_url(d, "") or ""): d for d in walk(data) if is_listed_offer(d)}


def _employer(d: dict) -> str:
    return _name(d.get("employer")) or d.get("employerName") or d.get("companyName") or ""


def _listed_offer(key: str, url: str, d: dict) -> Offer:
    return Offer(source=key, title=d["title"], url=url, company=_employer(d))


def _workplaces(d: dict) -> list:
    wp = d.get("workplace") or d.get("workplaces") or []
    return wp if isinstance(wp, list) else [wp]


def _place_name(w) -> str:
    return _name(w.get("location")) if isinstance(w, dict) else str(w)


def _locations(d: dict) -> str:
    locs = [_place_name(w) for w in _workplaces(d)]
    return ", ".join(dict.fromkeys(loc for loc in locs if loc))[:120]


def is_remote_mode(modes: str) -> bool:
    return "remote" in modes or "zdal" in modes


def _set_work_mode(o: Offer, d: dict) -> None:
    modes = " ".join(str(m) for m in (d.get("workModes") or [])).lower()
    o.remote = is_remote_mode(modes)
    o.work_mode = work_mode_from(modes, o.remote)


def _currency(sal: dict) -> str:
    return str(sal.get("currencySymbol") or sal.get("currency") or "PLN").replace("zł", "PLN")


def is_hourly(unit: str) -> bool:
    return "hour" in unit or "godz" in unit


def _period(sal: dict) -> str:
    unit = str(sal.get("timeUnit") or sal.get("period") or "").lower()
    return "hour" if is_hourly(unit) else "month"


def _set_salary(o: Offer, sal) -> None:
    if not isinstance(sal, dict):
        return
    o.salary_min, o.salary_max = to_float(sal.get("from")), to_float(sal.get("to"))
    o.salary_currency = _currency(sal)
    o.salary_period = _period(sal)


def _level(d: dict) -> str:
    return normalize_level(" ".join(str(x) for x in (d.get("positionLevels") or [])))


def _tag_name(v) -> str:
    return _name(v) or str(v)


def _technologies(d: dict) -> list[str]:
    return [_tag_name(t) for t in (d.get("technologies") or [])][:12]


def _contract_tags(d: dict) -> list[str]:
    return [_tag_name(c) for key in CONTRACT_KEYS for c in (d.get(key) or [])]


def _fill(o: Offer, d: dict) -> None:
    """Details from the offer's data in __NEXT_DATA__: place, work mode, salary, level, date, tags."""
    o.location = _locations(d) or o.location
    _set_work_mode(o, d)
    _set_salary(o, d.get("salary") or {})
    o.level = _level(d)
    o.published_at = iso(d.get("publicationDateUtc") or d.get("publicationDate"))
    o.tags = _technologies(d) + _contract_tags(d)
