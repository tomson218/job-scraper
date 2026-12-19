"""Boards without a convenient API (solid.jobs, inhire.io): we open the offer list in the browser,
scroll, collect links matching a pattern and filter locally by your phrases.

URLs and the link pattern are in config.json (sources.<board>.list_urls / link_pattern),
so if a board changes its URLs you can fix it in the settings without touching the code.
A URL may contain {kw} – then it is opened separately for every phrase."""
from urllib.parse import quote

from scraper.web.generic import offers_from_links
from scraper.parsing.models import Offer
from scraper.parsing.detect import match_keywords
from .base import Source

CLICK_MORE = ["Pokaż więcej", "Załaduj więcej", "Więcej ofert", "Load more", "Show more"]


class ListingSource(Source):
    local_filter = True

    def fetch(self) -> list[Offer]:
        pattern = self.cfg.get("link_pattern") or r"/offer|/oferta|/job"
        scrolls = int(self.cfg.get("scrolls", 8))
        found: dict[str, Offer] = {}
        for url in self._targets():
            if self.ctx.should_stop():
                break
            for o in self._list_offers(url, scrolls, pattern):
                found.setdefault(o.url, o)
        out = self._matching(found.values())
        self.log(f"{len(out)} match your phrases")
        return out

    def _targets(self):
        """Every list URL; one with {kw} once per phrase."""
        for tmpl in self.cfg.get("list_urls") or []:
            yield from self._expanded(tmpl)

    def _expanded(self, tmpl: str) -> list[str]:
        if "{kw}" in tmpl:
            return [tmpl.replace("{kw}", quote(self.search_term(k))) for k in self.keywords]
        return [tmpl]

    def _list_offers(self, url: str, scrolls: int, pattern: str) -> list[Offer]:
        res = self.ctx.browser.render(url, scrolls=scrolls, click_more=CLICK_MORE)
        if res["blocked"]:
            self.log(f"{url}: verification screen – try \"headless\": false")
            return []
        got = offers_from_links(res["links"], self.key, pattern)
        self.log(f"{url}: {len(got)} offers on the list")
        return got

    def _matching(self, offers) -> list[Offer]:
        """The offers with one of your phrases in the title or tags."""
        out = []
        for o in offers:
            o.keywords = match_keywords(f"{o.title} {' '.join(o.tags)}", self.keywords)
            if o.keywords:
                out.append(o.finalize())
        return out


class SolidJobs(ListingSource):
    key = "solidjobs"
    name = "solid.jobs"


class InHire(ListingSource):
    key = "inhire"
    name = "inhire.io"
