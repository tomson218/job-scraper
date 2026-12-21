"""Fetching one job board: its offers filtered (known-expired, excluded words, title phrases, repeats) and saved."""
from __future__ import annotations

import time
import traceback
from typing import Callable

from scraper.parsing import models
from scraper.parsing.detect import match_keywords, is_excluded
from scraper.sources.base import Context, short_error
from scraper.storage import db_save


def run_source(cls, ctx: Context, cfg: dict, log: Callable[[str], None]) -> dict:
    """One job board: fetch, drop the known-expired and unwanted offers, save the rest; its statistics."""
    t0 = time.time()
    offers, failure = _fetch(cls(ctx), cls, t0, log)
    if failure:
        return failure
    expired = _expired(ctx, cls, offers, log)
    source_cfg = cfg["sources"].get(cls.key, {})
    kept = kept_offers(offers, expired, cfg.get("keywords", []), source_cfg.get("strict_title_match", False),
                        cfg.get("exclude_keywords", []))
    new = db_save.upsert(kept)
    log(f"[{cls.name}] found {len(kept)}, new {new} ({time.time() - t0:.0f} s)")
    return {"found": len(kept), "new": new, "error": "", "secs": round(time.time() - t0)}


def _fetch(src, cls, t0: float, log: Callable[[str], None]) -> tuple[list, dict | None]:
    """(offers, None), or ([], the error statistics) when the job board failed."""
    try:
        return src.fetch(), None
    except Exception as e:
        msg = short_error(e)
        log(f"[{cls.name}] ERROR: {msg}")
        if not str(e):
            log(traceback.format_exc(limit=3))
        return [], {"found": 0, "new": 0, "error": msg, "secs": round(time.time() - t0)}


def _expired(ctx: Context, cls, offers: list, log: Callable[[str], None]) -> set[str]:
    expired = ctx.cache.expired_urls([o.url for o in offers])
    if expired:
        log(f"[{cls.name}] skipped {len(expired)} offers known to be expired")
    return expired


def is_fetchable(o: models.Offer, expired: set[str], exclude: list[str]) -> bool:
    """Has a title and a link, is not known to be expired and has no excluded word in the title."""
    return bool(o.title) and bool(o.url) and o.url not in expired and not is_excluded(o.title, exclude)


def is_title_match_ok(strict: bool, extra: list[str]) -> bool:
    """A board with a strict title match keeps only offers whose title has one of the phrases (e.g. OLX: the
    search returns many irrelevant ads)."""
    return not strict or bool(extra)


def _add_unique(unique: dict, kept: list, o: models.Offer) -> None:
    """The first copy of an offer is kept; a repeat only adds its phrases to it."""
    prev = unique.get(o.uid)
    if prev:
        prev.keywords = sorted({*prev.keywords, *o.keywords})
        return
    unique[o.uid] = o
    kept.append(o)


def kept_offers(offers: list, expired: set[str], kws: list, strict: bool, exclude: list[str]) -> list:
    kept: list = []
    unique: dict = {}
    for o in offers:
        if not is_fetchable(o, expired, exclude):
            continue
        extra = match_keywords(f"{o.title} {' '.join(o.tags)}", kws)
        if not is_title_match_ok(strict, extra):
            continue
        o.keywords = sorted({*o.keywords, *extra})
        _add_unique(unique, kept, o)
    return kept
