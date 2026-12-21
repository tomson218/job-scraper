"""Email notifications after a fetch: settings, choosing offers, the message, sending (fake SMTP), API."""
from __future__ import annotations

from conftest import USER

import smtplib

import pytest

from scraper.settings import settings_store
from scraper.storage import db, db_state
from scraper.parsing import models
from scraper.jobs import notify
from scraper.jobs.runner import Runner

SMTP = {"enabled": True, "smtp_host": "smtp.example.com", "smtp_port": 587, "security": "starttls",
        "username": "me@example.com", "password": "secret", "to": "me@example.com", "on_rules": True, "min_fit": 0}


class FakeSmtp:
    """Records what the code does with the SMTP connection."""
    instances: list["FakeSmtp"] = []

    def __init__(self, host, port, timeout=None, context=None):
        self.host, self.port = host, port
        self.calls: list[str] = []
        self.sent: list = []
        FakeSmtp.instances.append(self)

    def __enter__(self):
        return self

    def __exit__(self, *_exc):
        self.calls.append("quit")

    def starttls(self, context=None):
        self.calls.append("starttls")

    def login(self, user, password):
        self.calls.append(f"login {user}:{password}")

    def send_message(self, msg):
        self.calls.append("send")
        self.sent.append(msg)


class RefusingSmtp(FakeSmtp):
    def login(self, user, password):
        raise smtplib.SMTPAuthenticationError(535, b"bad credentials")


@pytest.fixture(autouse=True)
def fresh_fake():
    FakeSmtp.instances = []


def settings(**kw) -> dict:
    return notify.normalize({**SMTP, **kw})


def save_notify(**kw) -> None:
    cfg = settings_store.load(USER)
    cfg["notify"] = {**SMTP, **kw}
    settings_store.save(USER, cfg)


def offer(n: int, **kw) -> models.Offer:
    return models.Offer("pracuj", kw.pop("title", f"Analityk {n}"), f"https://p/{n}", company=f"Firma {n}", **kw)


# ------------------------------------------------------------------ settings
def test_normalize_keeps_the_old_password_when_none_is_given():
    result = notify.normalize({"smtp_host": " smtp.x.pl ", "password": ""}, {"password": "old"})
    expected = {"smtp_host": "smtp.x.pl", "password": "old", "security": "starttls", "smtp_port": 587,
                "enabled": False, "on_rules": True, "min_fit": 0, "username": "", "from_addr": "", "to": "",
                "panel_url": notify.DEFAULT_PANEL_URL}
    assert result == expected


@pytest.mark.parametrize("security,port,expected", [("ssl", None, 465), ("none", "abc", 25), ("starttls", 2525, 2525),
                                                    ("weird", 99999, 587)])
def test_port_defaults_follow_the_security_mode(security, port, expected):
    result = notify.normalize({"security": security, "smtp_port": port})["smtp_port"]
    assert result == expected


def test_public_settings_never_contain_the_password():
    result = {k: notify.public(SMTP)[k] for k in ("password", "password_set")}
    expected = {"password": "", "password_set": True}
    assert result == expected


# ------------------------------------------------------------------ choosing offers
def test_pick_takes_rule_marked_offers_and_good_cv_matches():
    profiles = [{"id": "d", "name": "Data", "skills": ["SQL", "Python"], "roles": ["Data Analyst"], "years": 1,
                 "level": "junior"}]
    offers = [
        {"uid": "star", "title": "Magazynier", "tags": "", "starred": 1, "status": "new"},
        {"uid": "fit", "title": "Junior Data Analyst", "tags": "SQL, Python", "starred": 0, "status": "new"},
        {"uid": "none", "title": "Kierowca", "tags": "", "starred": 0, "status": "new"},
    ]

    picked = notify.pick(offers, settings(min_fit=60), profiles)

    result = [(o["uid"], o["why"].split(" ")[0]) for o in picked]  # reason kind, best match first
    expected = [("fit", "CV"), ("star", "marked")]
    assert result == expected


def test_pick_ignores_rule_marks_when_switched_off():
    offers = [{"uid": "i", "title": "X", "tags": "", "starred": 0, "status": "interesting"}]

    result = notify.pick(offers, settings(on_rules=False), [])
    expected = []
    assert result == expected


def test_message_lists_offers_and_links_to_the_panel():
    offers = [{"title": "Analityk", "company": "Alfa", "location": "Kielce", "salary_text": "8000 zł",
               "why": "marked by a rule", "url": "https://p/1"}]

    msg = notify.build_message(offers, settings(panel_url="http://localhost:8080/"))

    body = msg.get_content()
    result = {"subject": msg["Subject"], "to": msg["To"], "has_offer": "• Analityk – Alfa (Kielce) | 8000 zł" in body,
              "panel": "Panel: http://localhost:8080/offers/fresh" in body}
    expected = {"subject": "Job offers: 1 new matching", "to": "me@example.com", "has_offer": True,
                "panel": True}
    assert result == expected


# ------------------------------------------------------------------ sending
def test_send_uses_starttls_and_login():
    notify.send(notify.test_message(settings()), settings(), smtp=FakeSmtp)

    server = FakeSmtp.instances[0]
    result = (server.host, server.port, server.calls)
    expected = ("smtp.example.com", 587, ["starttls", "login me@example.com:secret", "send", "quit"])
    assert result == expected


def test_send_over_ssl_without_login():
    s = settings(security="ssl", username="", smtp_port=465)

    notify.send(notify.test_message(s), s, smtp=None, smtp_ssl=FakeSmtp)

    result = FakeSmtp.instances[0].calls
    expected = ["send", "quit"]
    assert result == expected


def test_rejected_login_gives_a_readable_error():
    with pytest.raises(notify.NotifyError) as err:
        notify.send(notify.test_message(settings()), settings(), smtp=RefusingSmtp)

    result = str(err.value)
    expected = "the server rejected the login or password (for Gmail use an app password)"
    assert result == expected


def test_missing_server_is_reported_before_connecting():
    with pytest.raises(notify.NotifyError):
        notify.send(notify.test_message(settings(smtp_host="")), settings(smtp_host=""), smtp=FakeSmtp)

    result = FakeSmtp.instances
    expected = []
    assert result == expected


# ------------------------------------------------------------------ after a fetch
def test_run_sends_one_email_with_new_marked_offers_only(seed):
    since = db.now()
    starred, plain = seed(offer(1), offer(2))
    db_state.update_offer(USER, starred, starred=1)
    save_notify()

    res = notify.run(settings_store.load(USER), USER, since, lambda _m: None, smtp=FakeSmtp)

    body = FakeSmtp.instances[0].sent[0].get_content()
    result = (res, "Analityk 1" in body, "Analityk 2" in body)
    expected = ({"sent": 1, "offers": 1}, True, False)
    assert result == expected


def test_run_does_nothing_when_disabled(seed):
    since = db.now()
    uid, = seed(offer(1))
    db_state.update_offer(USER, uid, starred=1)
    save_notify(enabled=False)

    result = notify.run(settings_store.load(USER), USER, since, lambda _m: None, smtp=FakeSmtp)
    expected = {"sent": 0, "offers": 0}
    assert result == expected


def test_run_reports_send_errors_without_raising(seed):
    since = db.now()
    uid, = seed(offer(1))
    db_state.update_offer(USER, uid, starred=1)
    save_notify()
    log: list[str] = []

    res = notify.run(settings_store.load(USER), USER, since, log.append, smtp=RefusingSmtp)

    result = (res["sent"], log[-1].startswith("Notifications: the server rejected"))
    expected = (0, True)
    assert result == expected


def test_runner_notifies_after_the_fetch(monkeypatch):
    calls: list[str] = []
    monkeypatch.setattr(notify, "run", lambda cfg, user_id, since, log: calls.append(user_id) or {"sent": 0})
    monkeypatch.setattr("scraper.jobs.runner.ALL", [])

    Runner().run(check_alive=False)

    result = len(calls)
    expected = 1
    assert result == expected


# ------------------------------------------------------------------ API
def test_config_api_hides_the_password_and_keeps_it_on_save(client):
    client.put("/api/config", json={"notify": SMTP})

    shown = client.put("/api/config", json={"notify": {**SMTP, "password": "", "to": "other@example.com"}})

    result = {"shown": {k: shown.get_json()["notify"][k] for k in ("password", "password_set", "to")},
              "stored": settings_store.load(USER)["notify"]["password"]}
    expected = {"shown": {"password": "", "password_set": True, "to": "other@example.com"}, "stored": "secret"}
    assert result == expected


def test_test_email_endpoint_reports_missing_settings(client):
    r = client.post("/api/notify/test")

    result = (r.status_code, r.get_json())
    expected = (400, {"error": "fill in the SMTP server and the recipient address"})
    assert result == expected


def test_test_email_endpoint_sends_with_saved_settings(client, monkeypatch):
    save_notify()
    monkeypatch.setattr(notify.smtplib, "SMTP", FakeSmtp)

    r = client.post("/api/notify/test")

    result = (r.status_code, r.get_json(), FakeSmtp.instances[0].sent[0]["Subject"])
    expected = (200, {"sent": True, "to": "me@example.com"}, "Job offers: test notification")
    assert result == expected
