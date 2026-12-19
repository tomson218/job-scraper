"""Reposted ads: an earlier offer with the same title and company, in the same place, under another link (pure logic).

It is worth showing when you already did something with the earlier one, or when the earlier one was gone before
this one appeared.
"""
from __future__ import annotations

from datetime import datetime, timedelta

from scraper.parsing import geo
from scraper.common.predicates import is_present

#: an offer not listed for this long before the new one appeared counts as gone
GONE_AFTER = timedelta(days=14)
#: what you did with the earlier offer, the most important first
KINDS = ("applied", "rejected", "hidden", "reposted")


def _places(offer: dict) -> set[str]:
    parts = (offer.get("location") or "").split(",")
    return {geo.norm(part) for part in parts if part.strip()}


def _is_same_place(offer: dict, earlier: dict) -> bool:
    """The same title in another city is another job; an unknown location can be anywhere."""
    here, there = _places(offer), _places(earlier)
    shared = here & there
    is_unknown = not (is_present(here) and is_present(there))
    return is_unknown or is_present(shared)


def _is_earlier(offer: dict, other: dict) -> bool:
    return other["first_seen"] < offer["first_seen"]


def _is_application(earlier: dict) -> bool:
    return earlier["status"] in ("applied", "interview") or bool(earlier["applied_cv"])


def _is_gone(offer: dict, earlier: dict) -> bool:
    if earlier["alive"] == "dead":
        return True
    silence = datetime.fromisoformat(offer["first_seen"]) - datetime.fromisoformat(earlier["last_seen"])
    return silence > GONE_AFTER


def _kind(offer: dict, earlier: dict) -> str | None:
    if _is_application(earlier):
        return "applied"
    if earlier["status"] in ("rejected", "hidden"):
        return earlier["status"]
    if _is_gone(offer, earlier):
        return "reposted"
    return None


def is_candidate(offer: dict, other: dict) -> bool:
    return _is_earlier(offer, other) and _is_same_place(offer, other)


def _relevant(offer: dict, others: list[dict]) -> list[tuple[str, dict]]:
    """(kind, earlier copy) for every earlier copy in the same place that tells something."""
    found = [(_kind(offer, o), o) for o in others if is_candidate(offer, o)]
    return [(kind, o) for kind, o in found if kind]


def find(offer: dict, others: list[dict]) -> dict | None:
    """`others`: offers with the same title and company. Returns {kind, source, url, first_seen} or None."""
    relevant = _relevant(offer, others)
    if not relevant:
        return None
    newest = sorted(relevant, key=lambda pair: pair[1]["first_seen"], reverse=True)
    kind, earlier = min(newest, key=lambda pair: KINDS.index(pair[0]))
    return {"kind": kind, "source": earlier["source"], "url": earlier["url"], "first_seen": earlier["first_seen"]}
