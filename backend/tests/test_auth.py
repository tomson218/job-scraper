"""Panel accounts: register, log in, log out, the login gate, the secret key, the migration (cookies: test_auth_cookies.py)."""
from __future__ import annotations

from conftest import TEST_EMAIL, TEST_PASSWORD, USER

from scraper.storage import db, db_schema, db_state
from scraper.accounts import secret_key, users
from scraper.parsing.models import Offer

NEW_EMAIL = "new.user@example.com"

NEW_PASSWORD = "a long enough password"


def test_register_returns_the_account_without_the_password(anonymous_client):
    body = {"email": " New.User@Example.com ", "password": NEW_PASSWORD}

    response = anonymous_client.post("/api/auth/register", json=body)

    account = response.get_json()
    result = (response.status_code, account["email"], sorted(account))
    expected = (201, NEW_EMAIL, ["created_at", "email", "id", "role"])
    assert result == expected


def test_register_logs_the_new_user_in(anonymous_client):
    anonymous_client.post("/api/auth/register", json={"email": NEW_EMAIL, "password": NEW_PASSWORD})

    response = anonymous_client.get("/api/auth/me")

    result = (response.status_code, response.get_json()["email"])
    expected = (200, NEW_EMAIL)
    assert result == expected


def test_register_twice_with_the_same_email_is_a_conflict(anonymous_client):
    anonymous_client.post("/api/auth/register", json={"email": NEW_EMAIL, "password": NEW_PASSWORD})

    again = {"email": NEW_EMAIL.upper(), "password": NEW_PASSWORD}

    response = anonymous_client.post("/api/auth/register", json=again)

    result = (response.status_code, response.get_json()["error"])
    expected = (409, "an account with this e-mail already exists")
    assert result == expected


def test_register_rejects_a_bad_email_and_a_short_password(anonymous_client):
    bad_email = anonymous_client.post("/api/auth/register", json={"email": "not-an-email", "password": NEW_PASSWORD})
    short_password = anonymous_client.post("/api/auth/register", json={"email": NEW_EMAIL, "password": "short"})

    result = [(r.status_code, r.get_json()["error"]) for r in (bad_email, short_password)]
    expected = [(400, "enter a valid e-mail address"), (400, "the password must have at least 8 characters")]
    assert result == expected


def test_password_is_stored_only_as_a_hash(anonymous_client):
    anonymous_client.post("/api/auth/register", json={"email": NEW_EMAIL, "password": NEW_PASSWORD})

    with db.connect() as con:
        row = con.execute("SELECT password_hash FROM users WHERE email=?", (NEW_EMAIL,)).fetchone()
    stored = row["password_hash"]

    result = (NEW_PASSWORD in stored, stored.startswith("scrypt:"))
    expected = (False, True)
    assert result == expected


def test_login_with_the_right_password_starts_a_session(app):
    users.register(NEW_EMAIL, NEW_PASSWORD)
    browser = app.test_client()

    login = browser.post("/api/auth/login", json={"email": NEW_EMAIL, "password": NEW_PASSWORD})
    me = browser.get("/api/auth/me")

    result = (login.status_code, me.status_code, me.get_json()["email"])
    expected = (200, 200, NEW_EMAIL)
    assert result == expected


def test_login_with_a_wrong_password_or_unknown_email_is_refused(app):
    users.register(NEW_EMAIL, NEW_PASSWORD)
    browser = app.test_client()

    wrong_password = browser.post("/api/auth/login", json={"email": NEW_EMAIL, "password": "something else"})
    unknown_email = browser.post("/api/auth/login", json={"email": "nobody@example.com", "password": NEW_PASSWORD})

    result = [(r.status_code, r.get_json()["error"]) for r in (wrong_password, unknown_email)]
    expected = [(401, "wrong e-mail or password")] * 2
    assert result == expected


def test_logout_ends_the_session(client):
    client.post("/api/auth/logout")

    result = (client.get("/api/auth/me").status_code, client.get("/api/meta").status_code)
    expected = (401, 401)
    assert result == expected


def test_api_needs_a_logged_in_user(anonymous_client):
    response = anonymous_client.get("/api/offers")

    result = (response.status_code, response.get_json())
    expected = (401, {"error": "log in first"})
    assert result == expected


def test_health_and_docs_stay_public(anonymous_client):
    result = [anonymous_client.get(path).status_code for path in ("/api/health", "/api/openapi.yaml", "/api/docs")]
    expected = [200, 200, 200]
    assert result == expected


def test_logged_in_user_reaches_the_api(client):
    me = client.get("/api/auth/me").get_json()["email"]

    result = (me, client.get("/api/offers").status_code)
    expected = (TEST_EMAIL, 200)
    assert result == expected


def test_authenticate_ignores_email_case_and_spaces():
    result = users.authenticate(f"  {TEST_EMAIL.upper()} ", TEST_PASSWORD)["email"]
    expected = TEST_EMAIL
    assert result == expected


def test_get_returns_none_for_an_unknown_or_malformed_id():
    result = (users.get("999"), users.get("abc"))
    expected = (None, None)
    assert result == expected


def test_secret_key_is_generated_once_and_reused(tmp_path, monkeypatch):
    monkeypatch.delenv("JOBS_SECRET_KEY", raising=False)

    first, second = secret_key.load(tmp_path), secret_key.load(tmp_path)

    result = (first == second, len(first))
    expected = (True, 64)
    assert result == expected


def test_secret_key_from_the_environment_wins(tmp_path, monkeypatch):
    monkeypatch.setenv("JOBS_SECRET_KEY", "from-env")

    result = secret_key.load(tmp_path)
    expected = "from-env"
    assert result == expected


def test_migration_v8_adds_users_and_keeps_user_data(seed):
    uid, = seed(Offer("pracuj", "Analityk", "https://p/u", company="Alfa"))
    db_state.update_offer(USER, uid, status="applied", note="wysłane CV")
    with db.connect() as con:
        con.execute("DROP TABLE users")
        con.execute("UPDATE meta SET value='7' WHERE key='schema_version'")

    db.init()
    users.register(NEW_EMAIL, NEW_PASSWORD)

    row = db.get_offer(USER, uid)
    result = (row["status"], row["note"], users.authenticate(NEW_EMAIL, NEW_PASSWORD)["email"],
              db.get_meta("schema_version"))
    expected = ("applied", "wysłane CV", NEW_EMAIL, db_schema.SCHEMA_VERSION)
    assert result == expected
