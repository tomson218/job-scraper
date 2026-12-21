"""The top-offers e-mail: after every fetch, the offers that fit the user's CV best, sent from and to their Gmail.

Status "new" / "interesting" offers that are online are ranked by the best CV match. The same list is not sent twice
in a row – a fetch that changes nothing in the top N sends nothing ("Send now" in the panel always sends).
"""
from __future__ import annotations

from email.message import EmailMessage
from typing import Callable

from scraper.cv import fit
from scraper.google import gmail
from scraper.google.api_client import GoogleApi
from scraper.google.oauth import GoogleError
from scraper.storage import db, db_google

NO_PROFILES = "add a CV profile first – offers are ranked by how well they match your CV"


def _meta_key(user_id: int) -> str:
    return f"google_top_offers_sent:{int(user_id)}"


def _score(o: dict, profiles: list[dict]) -> int:
    best = fit.best(o, profiles)
    return best["score"] if best else 0


def has_score(o: dict) -> bool:
    return o["fit_score"] > 0


def ranked(offers: list[dict], profiles: list[dict], count: int) -> list[dict]:
    """The `count` best-matching offers, best first (an equal score: the newer offer first)."""
    scored = [{**o, "fit_score": _score(o, profiles)} for o in offers]
    return sorted(filter(has_score, scored), key=lambda o: -o["fit_score"])[:count]


def _offer_lines(i: int, o: dict) -> list[str]:
    company = f" – {o['company']}" if o.get("company") else ""
    salary = f" | {o['salary_text']}" if o.get("salary_text") else ""
    return [f"{i}. {o['title']}{company} ({o.get('location') or 'no location'}){salary}",
            f"   CV match {o['fit_score']}%", f"   {o['url']}"]


def build_message(offers: list[dict], address: str, panel_url: str) -> EmailMessage:
    msg = EmailMessage()
    msg["Subject"] = f"Job offers: your top {len(offers)} matches"
    msg["From"] = msg["To"] = address
    lines = [f"The {len(offers)} offers that match your CV best:", ""]
    for i, o in enumerate(offers, start=1):
        lines += [*_offer_lines(i, o), ""]
    lines.append(f"Panel: {panel_url}/offers")
    msg.set_content("\n".join(lines))
    return msg


def _fingerprint(offers: list[dict]) -> list[str]:
    return [o["uid"] for o in offers]


def is_already_sent(user_id: int, offers: list[dict]) -> bool:
    return db.get_meta(_meta_key(user_id)) == _fingerprint(offers)


def has_offers(offers: list[dict]) -> bool:
    return bool(offers)


def is_worth_sending(user_id: int, offers: list[dict]) -> bool:
    return has_offers(offers) and not is_already_sent(user_id, offers)


def _send(api: GoogleApi, offers: list[dict], address: str, panel_url: str) -> None:
    gmail.send(api, build_message(offers, address, panel_url))
    db.set_meta(_meta_key(api.user_id), _fingerprint(offers))


def pick(cfg: dict, user_id: int, count: int) -> list[dict]:
    profiles = fit.normalize_profiles(cfg.get("cv_profiles"))
    if not profiles:
        raise GoogleError(NO_PROFILES)
    return ranked(db_google.offers_to_rank(user_id), profiles, count)


def send_now(api: GoogleApi, cfg: dict, count: int, panel_url: str) -> dict:
    """The "Send now" button: always sends (raises GoogleError when it cannot)."""
    address = gmail.address(api)  # first: a missing connection is the first thing to fix
    offers = pick(cfg, api.user_id, count)
    if not has_offers(offers):
        raise GoogleError("no open offer matches your CV yet")
    _send(api, offers, address, panel_url)
    return {"sent": True, "offers": len(offers), "to": address}


def after_fetch(api: GoogleApi, cfg: dict, count: int, panel_url: str, log: Callable[[str], None]) -> dict:
    """After a fetch: sends only when the top list changed since the last e-mail."""
    offers = pick(cfg, api.user_id, count)
    if not is_worth_sending(api.user_id, offers):
        log("Google: the top offers did not change – no e-mail sent")
        return {"sent": 0, "offers": len(offers)}
    address = gmail.address(api)
    _send(api, offers, address, panel_url)
    log(f"Google: sent your top {len(offers)} offers to {address}")
    return {"sent": 1, "offers": len(offers)}
