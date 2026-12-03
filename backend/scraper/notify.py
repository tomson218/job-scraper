"""Email notifications after fetching offers (SMTP).

refresh.bat and the Docker scheduler fetch offers with nobody watching – after the rules run, the user gets one
email listing the NEW offers of this run that a rule starred / marked interesting, or that match a CV well enough.

Settings live in config.json under "notify". The SMTP password is stored there too (plain text, like the rest of
the user's data in data/) and is never sent back to the panel – the API only says whether it is set.
"""
from __future__ import annotations

import smtplib
import ssl
from email.message import EmailMessage
from typing import Callable

from . import db, fit

SECURITY = ("starttls", "ssl", "none")
DEFAULT_PORTS = {"starttls": 587, "ssl": 465, "none": 25}
DEFAULT_PANEL_URL = "http://127.0.0.1:5055"
MAX_LISTED = 30
TIMEOUT_SECONDS = 20

_TEXT_KEYS = ("smtp_host", "username", "from_addr", "to", "panel_url")


class NotifyError(Exception):
    """Sending failed – the message (in Polish) is shown in the panel / log."""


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


def normalize(new, old: dict | None = None) -> dict:
    """Saved settings: an empty password keeps the old one (the panel never receives the password)."""
    n = new if isinstance(new, dict) else {}
    prev = old if isinstance(old, dict) else {}
    security = n.get("security") if n.get("security") in SECURITY else "starttls"
    out: dict = {k: str(n.get(k) or "").strip()[:300] for k in _TEXT_KEYS}
    out.update(
        enabled=bool(n.get("enabled")),
        security=security,
        smtp_port=_port(n.get("smtp_port"), security),
        password=str(n.get("password") or "") or str(prev.get("password") or ""),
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
        reasons.append("oznaczona przez regułę")
    if is_good_fit(score, settings):
        reasons.append(f"dopasowanie CV {score}%")
    return reasons


def pick(offers: list[dict], settings: dict, profiles: list[dict]) -> list[dict]:
    """Offers worth an email, each with `why` (reason in Polish). Best CV match first."""
    scored = [(o, _fit_score(o, profiles)) for o in offers]
    picked = [{**o, "fit_score": score, "why": ", ".join(reasons)}
              for o, score in scored if (reasons := _reasons(o, score, settings))]
    return sorted(picked, key=lambda o: -o["fit_score"])


# ----------------------------------------------------------------- the message
def _offer_line(o: dict) -> str:
    company = f" – {o['company']}" if o.get("company") else ""
    salary = f" | {o['salary_text']}" if o.get("salary_text") else ""
    return f"• {o['title']}{company} ({o.get('location') or 'brak lokalizacji'}){salary}\n  {o['why']}\n  {o['url']}"


def build_message(offers: list[dict], settings: dict) -> EmailMessage:
    listed = offers[:MAX_LISTED]
    more = len(offers) - len(listed)
    msg = EmailMessage()
    msg["Subject"] = f"Oferty pracy: {len(offers)} nowych pasujących"
    msg["From"] = settings["from_addr"] or settings["username"]
    msg["To"] = settings["to"]
    body = [f"Nowe oferty, które warto zobaczyć ({len(offers)}):", "", *(_offer_line(o) for o in listed)]
    if more > 0:
        body += ["", f"… i {more} więcej w panelu."]
    body += ["", f"Panel: {settings['panel_url']}/offers/fresh"]
    msg.set_content("\n".join(body))
    return msg


def test_message(settings: dict) -> EmailMessage:
    msg = EmailMessage()
    msg["Subject"] = "Oferty pracy: testowe powiadomienie"
    msg["From"] = settings["from_addr"] or settings["username"]
    msg["To"] = settings["to"]
    msg.set_content("To jest testowa wiadomość z panelu ofert pracy – powiadomienia e-mail działają.\n\n"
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


def send(msg: EmailMessage, settings: dict, smtp: SmtpFactory | None = None,
         smtp_ssl: SmtpFactory | None = None) -> None:
    """Sends one message. smtp / smtp_ssl replace smtplib.SMTP / SMTP_SSL in tests."""
    if not is_ready(settings):
        raise NotifyError("uzupełnij serwer SMTP i adres odbiorcy")
    host, port = settings["smtp_host"], settings["smtp_port"]
    try:
        if is_ssl(settings):
            server = (smtp_ssl or smtplib.SMTP_SSL)(host, port, timeout=TIMEOUT_SECONDS,
                                                    context=ssl.create_default_context())
        else:
            server = (smtp or smtplib.SMTP)(host, port, timeout=TIMEOUT_SECONDS)
        with server:
            if is_starttls(settings):
                server.starttls(context=ssl.create_default_context())
            if has_login(settings):
                server.login(settings["username"], settings["password"])
            server.send_message(msg)
    except smtplib.SMTPAuthenticationError as e:
        raise NotifyError("serwer odrzucił login lub hasło (dla Gmaila użyj hasła aplikacji)") from e
    except (smtplib.SMTPException, OSError) as e:
        raise NotifyError(f"nie udało się wysłać e-maila ({type(e).__name__}: {e})") from e


def run(cfg: dict, since: str, log: Callable[[str], None], smtp: SmtpFactory | None = None,
        smtp_ssl: SmtpFactory | None = None) -> dict:
    """After a fetch: one email with the offers found since `since` that are worth it. Returns statistics."""
    settings = normalize(cfg.get("notify"))
    if not settings["enabled"]:
        return {"sent": 0, "offers": 0}
    offers = pick(db.offers_found_since(since), settings, fit.normalize_profiles(cfg.get("cv_profiles")))
    if not offers:
        log("Powiadomienia: brak nowych pasujących ofert – nie wysyłam e-maila")
        return {"sent": 0, "offers": 0}
    try:
        send(build_message(offers, settings), settings, smtp, smtp_ssl)
    except NotifyError as e:
        log(f"Powiadomienia: {e}")
        return {"sent": 0, "offers": len(offers), "error": str(e)}
    log(f"Powiadomienia: wysłano e-mail z {len(offers)} ofertami do {settings['to']}")
    return {"sent": 1, "offers": len(offers)}
