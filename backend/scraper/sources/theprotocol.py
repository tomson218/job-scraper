"""theprotocol.it (Grupa Pracuj) – a Next.js page; data from __NEXT_DATA__ or from links."""
from urllib.parse import quote

from scraper.web.generic import offers_from_json, offers_from_links, soup_links, walk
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
            url = f"https://theprotocol.it/filtry/{quote(term)};kw" + (f"?pageNumber={page}" if page > 1 else "")
            got = self._page(url)
            new = {o.url: o for o in got if o.url not in out}
            out.update(new)
            if len(got) < 15 or not new:
                break
        return list(out.values())

    def _page(self, url: str) -> list[Offer]:
        if not self._use_browser:
            try:
                offers = self.parse_html(self.ctx.http.get(url).text)
                if offers:
                    return offers
            except Blocked as e:
                self.log(f"{e} – switching to the browser")
            self._use_browser = True
        res = self.ctx.browser.render(url, scrolls=3)
        offers = self.parse_html(res["html"])
        if not offers:
            for j in res["json"]:
                offers += [self._enrich(o, None) for o in offers_from_json(j["data"], self.key, _url)]
        return offers or offers_from_links(res["links"], self.key, LINK_RX)

    def parse_html(self, html: str) -> list[Offer]:
        data = next_data(html)
        offers: list[Offer] = []
        if data:
            raw = {(_url(d, "") or ""): d for d in walk(data) if d.get("offerUrlName") and d.get("title")}
            for url, d in raw.items():
                o = Offer(source=self.key, title=d["title"], url=url,
                          company=_name(d.get("employer")) or d.get("employerName") or d.get("companyName") or "")
                offers.append(self._enrich(o, d))
            if not offers:
                offers = offers_from_json(data, self.key, _url, require_company=False)
        if not offers:
            offers = offers_from_links(soup_links(html, "https://theprotocol.it"), self.key, LINK_RX)
        return offers

    @staticmethod
    def _enrich(o: Offer, d):
        if d:
            wp = d.get("workplace") or d.get("workplaces") or []
            locs = [(_name(w.get("location")) if isinstance(w, dict) else str(w)) for w in (wp if isinstance(wp, list) else [wp])]
            o.location = ", ".join(dict.fromkeys(l for l in locs if l))[:120] or o.location
            modes = " ".join(str(m) for m in (d.get("workModes") or []))
            o.remote = "remote" in modes.lower() or "zdal" in modes.lower()
            o.work_mode = work_mode_from(modes.lower(), o.remote)
            sal = d.get("salary") or {}
            if isinstance(sal, dict):
                o.salary_min, o.salary_max = to_float(sal.get("from")), to_float(sal.get("to"))
                o.salary_currency = str(sal.get("currencySymbol") or sal.get("currency") or "PLN").replace("zł", "PLN")
                unit = str(sal.get("timeUnit") or sal.get("period") or "").lower()
                o.salary_period = "hour" if "hour" in unit or "godz" in unit else "month"
            o.level = normalize_level(" ".join(str(x) for x in (d.get("positionLevels") or [])))
            o.published_at = iso(d.get("publicationDateUtc") or d.get("publicationDate"))
            o.tags = [_name(t) or str(t) for t in (d.get("technologies") or [])][:12]
            for key in ("typesOfContracts", "typesOfContract", "contractTypes"):
                for c in d.get(key) or []:
                    o.tags.append(_name(c) or str(c))
        return o.finalize()


def _name(v):
    if isinstance(v, dict):
        return v.get("name") or v.get("value") or ""
    return v if isinstance(v, str) else ""
