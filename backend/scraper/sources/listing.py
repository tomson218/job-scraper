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
                    self.log(f"{url}: verification screen – try \"headless\": false")
                    continue
                got = offers_from_links(res["links"], self.key, pattern)
                self.log(f"{url}: {len(got)} offers on the list")
                for o in got:
                    found.setdefault(o.url, o)
        out = []
        for o in found.values():
            o.keywords = match_keywords(f"{o.title} {' '.join(o.tags)}", self.keywords)
            if o.keywords:
                out.append(o.finalize())
        self.log(f"{len(out)} match your phrases")
        return out


class SolidJobs(ListingSource):
    key = "solidjobs"
    name = "solid.jobs"


class InHire(ListingSource):
    key = "inhire"
    name = "inhire.io"
