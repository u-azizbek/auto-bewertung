"""Email sign-up and Google sign-in, against the real Postgres (rolled back after each test)."""

import uuid
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.api.routes import auth as auth_routes
from app.core import security
from app.core.config import get_settings
from app.db.session import engine, get_db
from app.main import app
from app.models import Membership, User
from app.services import google_login


@pytest.fixture
def db():
    try:
        conn = engine.connect()
    except OperationalError:
        pytest.skip("database not reachable")
    outer = conn.begin()
    session = Session(
        bind=conn,
        join_transaction_mode="create_savepoint",
        autoflush=False,
        expire_on_commit=False,
    )
    app.dependency_overrides[get_db] = lambda: session
    yield session
    app.dependency_overrides.clear()
    session.close()
    outer.rollback()
    conn.close()


def _email() -> str:
    return f"test-{uuid.uuid4().hex[:10]}@example.test"


def _signup(client: TestClient, address: str, **overrides):
    body = {
        "full_name": "Anna Example",
        "organization_name": "Café Example",
        "email": address,
        "password": "a long enough password",
        **overrides,
    }
    return client.post("/api/v1/auth/signup", json=body)


def test_signup_creates_owner_and_signs_in(db):
    client = TestClient(app)
    email = _email()
    r = _signup(client, email.upper())
    assert r.status_code == 201
    me = r.json()
    assert me["email"] == email
    assert me["organizations"] == [
        {
            "id": me["organizations"][0]["id"],
            "name": "Café Example",
            "role": "owner",
            "is_simulation": False,
        }
    ]
    assert client.get("/api/v1/auth/me").json()["email"] == email
    # ...and can log in again with the password.
    fresh = TestClient(app)
    assert (
        fresh.post(
            "/api/v1/auth/login", json={"email": email, "password": "a long enough password"}
        ).status_code
        == 200
    )


def test_signup_rejects_existing_email(db):
    email = _email()
    assert _signup(TestClient(app), email).status_code == 201
    assert _signup(TestClient(app), email.upper()).status_code == 409


@pytest.mark.parametrize(
    "override",
    [
        {"password": "short"},
        {"email": "not-an-email"},
        {"full_name": "   "},
        {"organization_name": ""},
    ],
)
def test_signup_validates_input(db, override):
    assert _signup(TestClient(app), _email(), **override).status_code == 422


# --- Google ---------------------------------------------------------------------------------


@pytest.fixture
def google(monkeypatch):
    """Google configured, and a stub for the code exchange returning `identity`."""
    settings = get_settings()
    monkeypatch.setattr(settings, "google_client_id", "client-id")
    monkeypatch.setattr(settings, "google_client_secret", "client-secret")
    holder: dict = {}

    def exchange(code, verifier):
        assert code == "the-code" and verifier
        return holder["identity"]

    monkeypatch.setattr(google_login, "exchange_code", exchange)
    return holder


def _google_round_trip(client: TestClient, next_path: str = "/dashboard/inbox"):
    start = client.get(
        "/api/v1/auth/google/start", params={"next": next_path}, follow_redirects=False
    )
    assert start.status_code == 302
    query = parse_qs(urlparse(start.headers["location"]).query)
    assert query["redirect_uri"] == [get_settings().google_login_redirect_uri]
    assert query["code_challenge_method"] == ["S256"]
    return client.get(
        "/api/v1/auth/google/callback",
        params={"code": "the-code", "state": query["state"][0]},
        follow_redirects=False,
    )


def test_google_creates_account_with_organization(db, google):
    email = _email()
    google["identity"] = google_login.GoogleIdentity("sub-" + email, email, True, "Ben Google")
    client = TestClient(app)
    r = _google_round_trip(client)
    assert r.status_code == 302 and r.headers["location"] == "/dashboard/inbox"
    me = client.get("/api/v1/auth/me").json()
    assert me["full_name"] == "Ben Google"
    assert [(o["name"], o["role"]) for o in me["organizations"]] == [
        ("Ben Google's business", "owner")
    ]


def test_google_links_existing_account_by_verified_email(db, google):
    email = _email()
    assert _signup(TestClient(app), email).status_code == 201
    google["identity"] = google_login.GoogleIdentity("sub-" + email, email, True, "Other Name")
    client = TestClient(app)
    assert _google_round_trip(client).status_code == 302
    user = db.scalar(select(User).where(User.email == email))
    assert user.google_sub == "sub-" + email
    assert user.full_name == "Anna Example"  # kept
    assert len(db.scalars(select(Membership).where(Membership.user_id == user.id)).all()) == 1


def test_google_refuses_unverified_email(db, google):
    email = _email()
    google["identity"] = google_login.GoogleIdentity("sub-" + email, email, False, None)
    r = _google_round_trip(TestClient(app))
    assert r.headers["location"].startswith("/login?error=google_unverified")
    assert db.scalar(select(User).where(User.email == email)) is None


def test_google_callback_needs_matching_state(db, google):
    client = TestClient(app)
    client.get("/api/v1/auth/google/start", follow_redirects=False)
    r = client.get(
        "/api/v1/auth/google/callback",
        params={"code": "the-code", "state": "forged"},
        follow_redirects=False,
    )
    assert r.headers["location"].startswith("/login?error=google_expired")
    # Without the state cookie at all:
    r = TestClient(app).get(
        "/api/v1/auth/google/callback", params={"code": "x", "state": "y"}, follow_redirects=False
    )
    assert r.headers["location"] == "/login?error=google_expired"


def test_google_start_without_configuration(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "google_client_id", "")
    r = TestClient(app).get("/api/v1/auth/google/start", follow_redirects=False)
    assert r.headers["location"] == "/login?error=google_unavailable"


@pytest.mark.parametrize("bad", ["https://evil.example", "//evil.example", "/\\evil.example"])
def test_next_must_stay_on_site(bad):
    assert auth_routes._safe_next(bad) == "/dashboard"


def test_signed_data_is_bound_to_purpose():
    token = security.sign_data("google-login", {"a": 1}, 60)
    assert security.read_signed("google-login", token) == {"a": 1}
    assert security.read_signed("session", token) is None
    assert security.read_signed("google-login", token + "x") is None
