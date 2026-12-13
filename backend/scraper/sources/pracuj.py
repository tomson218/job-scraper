"""pracuj.pl – the results list is a Next.js page with data in __NEXT_DATA__.
Pracuj often puts up bot protection – then we switch to the browser."""
from urllib.parse import quote

from scraper.web.generic import offers_from_json, offers_from_links, walk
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
            url = f"https://www.pracuj.pl/praca/{quote(term)};kw" + (f"?pn={page}" if page > 1 else "")
            got = self._page(url)
            new = {o.url: o for o in got if o.url not in out}
            out.update(new)
            if len(got) < 20 or not new:
                break
        return list(out.values())

    def _page(self, url: str) -> list[Offer]:
        if not self._use_browser:
            try:
                html = self.ctx.http.get(url).text
                offers = self.parse_html(html)
                if offers:
                    return offers
            except Blocked as e:
                self.log(f"{e} – switching to the browser")
            self._use_browser = True
        res = self.ctx.browser.render(url, scrolls=3)
        if res["blocked"]:
            raise Blocked("pracuj.pl showed a verification screen – set \"headless\": false in Settings")
        offers = self.parse_html(res["html"])
        if not offers:
            for j in res["json"]:
                offers += offers_from_json(j["data"], self.key, _url_from_json)
        return offers or offers_from_links(res["links"], self.key, LINK_RX)

    def parse_html(self, html: str) -> list[Offer]:
        data = next_data(html)
        offers: dict[str, Offer] = {}
        if data:
            for g in walk(data):
                if "jobTitle" in g and isinstance(g.get("offers"), list) and g["offers"]:
                    o = self._grouped(g)
                    if o:
                        offers.setdefault(o.url, o)
            if not offers:
                for o in offers_from_json(data, self.key, _url_from_json):
                    offers.setdefault(o.url, o)
        if not offers:
            from scraper.web.generic import soup_links
            for o in offers_from_links(soup_links(html, "https://www.pracuj.pl"), self.key, LINK_RX):
                offers.setdefault(o.url, o)
        return list(offers.values())

    @staticmethod
    def _grouped(g: dict):
        first = next((x for x in g["offers"] if isinstance(x, dict) and x.get("offerAbsoluteUri")), None)
        if not first:
            return None
        o = Offer(source="pracuj", title=g.get("jobTitle") or "", url=first["offerAbsoluteUri"],
                  company=g.get("companyName") or "")
        places = [x.get("displayWorkplace") for x in g["offers"] if isinstance(x, dict) and x.get("displayWorkplace")]
        o.location = ", ".join(dict.fromkeys(places))[:120]
        modes = " ".join(str(m) for m in (g.get("workModes") or [])).lower()
        # workModes is e.g. ["Praca zdalna", "Praca hybrydowa (2 dni w tyg. stacjonarnie)", "Praca stacjonarna"]
        o.remote = bool(g.get("isRemoteWorkAllowed")) or "home-office" in modes or "zdaln" in modes or "remote" in modes
        o.work_mode = work_mode_from(modes, o.remote)
        sal = g.get("salaryDisplayText") or ""
        if sal:
            o.salary_text = sal
            o.salary_min, o.salary_max, o.salary_currency, o.salary_period = parse_salary_text(sal)
        o.level = normalize_level(" ".join(str(x) for x in (g.get("positionLevels") or [])))
        o.published_at = iso(g.get("lastPublicated") or g.get("publicationDate"))
        o.tags = [str(t) for t in (g.get("technologies") or [])][:12]
        o.tags += [str(t) for t in (g.get("typesOfContract") or [])][:3]
        return o.finalize()


def _url_from_json(d: dict, raw: str):
    if raw and ",oferta," in raw:
        return raw if raw.startswith("http") else f"https://www.pracuj.pl{raw}"
    return None
