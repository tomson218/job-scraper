"""Email notifications after fetching offers (SMTP).

`python -m scraper.jobs.run` and the Docker scheduler fetch offers with nobody watching – after the rules run, the user gets one
email listing the NEW offers of this run that a rule starred / marked interesting, or that match a CV well enough.

Settings live in config.json under "notify". The SMTP password is stored there too (plain text, like the rest of
the user's data in data/) and is never sent back to the panel – the API only says whether it is set.
"""
from __future__ import annotations

import smtplib
import ssl
from email.message import EmailMessage
from typing import Callable

from scraper.storage import db_checks
from scraper.cv import fit

SECURITY = ("starttls", "ssl", "none")
DEFAULT_PORTS = {"starttls": 587, "ssl": 465, "none": 25}
DEFAULT_PANEL_URL = "http://127.0.0.1:5055"
MAX_LISTED = 30
TIMEOUT_SECONDS = 20

_TEXT_KEYS = ("smtp_host", "username", "from_addr", "to", "panel_url")


class NotifyError(Exception):
    """Sending failed – the message is shown in the panel / log."""


def _port(v, security: str) -> int:
    try:
        n = int(v)
    except (TypeError, ValueError):
        return DEFAULT_PORTS[security]
    return n if 0 < n < 65536 else DEFAULT_PORTS[security]


def _percent(v) -> int:
    try:
        return max(0, min(100, int(v)))
    except (TypeError, ValueError):
        return 0


def _dict_or_empty(value) -> dict:
    return value if isinstance(value, dict) else {}


def _security(n: dict) -> str:
    return n.get("security") if n.get("security") in SECURITY else "starttls"


def _text(n: dict, key: str) -> str:
    return str(n.get(key) or "").strip()[:300]


def _password(n: dict, prev: dict) -> str:
    """An empty password keeps the saved one."""
    return str(n.get("password") or "") or str(prev.get("password") or "")


def normalize(new, old: dict | None = None) -> dict:
    """Saved settings: an empty password keeps the old one (the panel never receives the password)."""
    n = _dict_or_empty(new)
    prev = _dict_or_empty(old)
    security = _security(n)
    out: dict = {k: _text(n, k) for k in _TEXT_KEYS}
    out.update(
        enabled=bool(n.get("enabled")),
        security=security,
        smtp_port=_port(n.get("smtp_port"), security),
        password=_password(n, prev),
        on_rules=n.get("on_rules", True) is not False,
        min_fit=_percent(n.get("min_fit")),
    )
    out["panel_url"] = out["panel_url"].rstrip("/") or DEFAULT_PANEL_URL
    return out


def public(raw) -> dict:
    """Settings for the panel: without the password, with `password_set`."""
    cfg = normalize(raw)
    return {**{k: v for k, v in cfg.items() if k != "password"}, "password": "", "password_set": bool(cfg["password"])}


# ----------------------------------------------------------------- which offers to send
def is_starred(o: dict) -> bool:
    return bool(o.get("starred"))


def is_interesting(o: dict) -> bool:
    return o.get("status") == "interesting"


def is_marked(o: dict) -> bool:
    """A rule (or the user) starred the offer or moved it to "interesting"."""
    return is_starred(o) or is_interesting(o)


def notifies_on_rules(settings: dict) -> bool:
    return bool(settings["on_rules"])


def has_fit_condition(settings: dict) -> bool:
    return settings["min_fit"] > 0


def is_good_fit(score: int, settings: dict) -> bool:
    return has_fit_condition(settings) and score >= settings["min_fit"]


def _fit_score(o: dict, profiles: list[dict]) -> int:
    best = fit.best(o, profiles)
    return best["score"] if best else 0


def _reasons(o: dict, score: int, settings: dict) -> list[str]:
    reasons = []
    if notifies_on_rules(settings) and is_marked(o):
        reasons.append("marked by a rule")
    if is_good_fit(score, settings):
        reasons.append(f"CV match {score}%")
    return reasons


def pick(offers: list[dict], settings: dict, profiles: list[dict]) -> list[dict]:
    """Offers worth an email, each with `why` (the reason). Best CV match first."""
    scored = [(o, _fit_score(o, profiles)) for o in offers]
    picked = [{**o, "fit_score": score, "why": ", ".join(reasons)}
              for o, score in scored if (reasons := _reasons(o, score, settings))]
    return sorted(picked, key=lambda o: -o["fit_score"])


# ----------------------------------------------------------------- the message
def _offer_line(o: dict) -> str:
    company = f" – {o['company']}" if o.get("company") else ""
    salary = f" | {o['salary_text']}" if o.get("salary_text") else ""
    return f"• {o['title']}{company} ({o.get('location') or 'no location'}){salary}\n  {o['why']}\n  {o['url']}"


def build_message(offers: list[dict], settings: dict) -> EmailMessage:
    listed = offers[:MAX_LISTED]
    more = len(offers) - len(listed)
    msg = EmailMessage()
    msg["Subject"] = f"Job offers: {len(offers)} new matching"
    msg["From"] = settings["from_addr"] or settings["username"]
    msg["To"] = settings["to"]
    body = [f"New offers worth a look ({len(offers)}):", "", *(_offer_line(o) for o in listed)]
    if more > 0:
        body += ["", f"… and {more} more in the panel."]
    body += ["", f"Panel: {settings['panel_url']}/offers/fresh"]
    msg.set_content("\n".join(body))
    return msg


def test_message(settings: dict) -> EmailMessage:
    msg = EmailMessage()
    msg["Subject"] = "Job offers: test notification"
    msg["From"] = settings["from_addr"] or settings["username"]
    msg["To"] = settings["to"]
    msg.set_content("This is a test message from the job offers panel – e-mail notifications work.\n\n"
                    f"Panel: {settings['panel_url']}")
    return msg


# ----------------------------------------------------------------- sending
SmtpFactory = Callable[..., smtplib.SMTP]


def is_ready(settings: dict) -> bool:
    return bool(settings["smtp_host"]) and bool(settings["to"])


def has_login(settings: dict) -> bool:
    return bool(settings["username"])


def is_ssl(settings: dict) -> bool:
    return settings["security"] == "ssl"


def is_starttls(settings: dict) -> bool:
    return settings["security"] == "starttls"


def _server(settings: dict, smtp: SmtpFactory | None, smtp_ssl: SmtpFactory | None) -> smtplib.SMTP:
    host, port = settings["smtp_host"], settings["smtp_port"]
    if is_ssl(settings):
        return (smtp_ssl or smtplib.SMTP_SSL)(host, port, timeout=TIMEOUT_SECONDS,
                                              context=ssl.create_default_context())
    return (smtp or smtplib.SMTP)(host, port, timeout=TIMEOUT_SECONDS)


def _deliver(server: smtplib.SMTP, msg: EmailMessage, settings: dict) -> None:
    with server:
        if is_starttls(settings):
            server.starttls(context=ssl.create_default_context())
        if has_login(settings):
            server.login(settings["username"], settings["password"])
        server.send_message(msg)


def send(msg: EmailMessage, settings: dict, smtp: SmtpFactory | None = None,
         smtp_ssl: SmtpFactory | None = None) -> None:
    """Sends one message. smtp / smtp_ssl replace smtplib.SMTP / SMTP_SSL in tests."""
    if not is_ready(settings):
        raise NotifyError("fill in the SMTP server and the recipient address")
    try:
        _deliver(_server(settings, smtp, smtp_ssl), msg, settings)
    except smtplib.SMTPAuthenticationError as e:
        raise NotifyError("the server rejected the login or password (for Gmail use an app password)") from e
    except (smtplib.SMTPException, OSError) as e:
        raise NotifyError(f"could not send the e-mail ({type(e).__name__}: {e})") from e


def run(cfg: dict, user_id: int, since: str, log: Callable[[str], None], smtp: SmtpFactory | None = None,
        smtp_ssl: SmtpFactory | None = None) -> dict:
    """After a fetch: one email to `user_id` (their `cfg`) with the new offers worth it. Returns statistics."""
    settings = normalize(cfg.get("notify"))
    if not settings["enabled"]:
        return {"sent": 0, "offers": 0}
    offers = pick(db_checks.offers_found_since(user_id, since), settings, fit.normalize_profiles(cfg.get("cv_profiles")))
    if not offers:
        log("Notifications: no new matching offers – no e-mail sent")
        return {"sent": 0, "offers": 0}
    try:
        send(build_message(offers, settings), settings, smtp, smtp_ssl)
    except NotifyError as e:
        log(f"Notifications: {e}")
        return {"sent": 0, "offers": len(offers), "error": str(e)}
    log(f"Notifications: sent an e-mail with {len(offers)} offers to {settings['to']}")
    return {"sent": 1, "offers": len(offers)}
