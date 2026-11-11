"""Portale bez wygodnego API (solid.jobs, inhire.io): otwieramy listę ofert w przeglądarce,
przewijamy, zbieramy linki pasujące do wzorca i filtrujemy lokalnie po Twoich frazach.

Adresy i wzorzec linków są w config.json (sources.<portal>.list_urls / link_pattern),
więc jeśli portal zmieni adresy, poprawisz to w ustawieniach bez grzebania w kodzie.
Adres może zawierać {kw} – wtedy otwieramy go osobno dla każdej frazy."""
from urllib.parse import quote

from ..generic import offers_from_links
from ..models import Offer, match_keywords
from .base import Source


class ListingSource(Source):
    local_filter = True

    def fetch(self) -> list[Offer]:
        urls = self.cfg.get("list_urls") or []
        pattern = self.cfg.get("link_pattern") or r"/offer|/oferta|/job"
        scrolls = int(self.cfg.get("scrolls", 8))
        found: dict[str, Offer] = {}
        for tmpl in urls:
            targets = ([tmpl.replace("{kw}", quote(self.search_term(k))) for k in self.keywords]
                       if "{kw}" in tmpl else [tmpl])
            for url in targets:
                if self.ctx.should_stop():
                    break
                res = self.ctx.browser.render(url, scrolls=scrolls,
                                              click_more=["Pokaż więcej", "Załaduj więcej", "Więcej ofert",
                                                          "Load more", "Show more"])
                if res["blocked"]:
                    self.log(f"{url}: ekran weryfikacji – spróbuj \"headless\": false")
                    continue
                got = offers_from_links(res["links"], self.key, pattern)
                self.log(f"{url}: {len(got)} ofert na liście")
                for o in got:
                    found.setdefault(o.url, o)
        out = []
        for o in found.values():
            o.keywords = match_keywords(f"{o.title} {' '.join(o.tags)}", self.keywords)
            if o.keywords:
                out.append(o.finalize())
        self.log(f"{len(out)} pasuje do Twoich fraz")
        return out


class SolidJobs(ListingSource):
    key = "solidjobs"
    name = "solid.jobs"


class InHire(ListingSource):
    key = "inhire"
    name = "inhire.io"
