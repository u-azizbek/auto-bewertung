import time
import uuid

from fastapi.testclient import TestClient

from app.core import security
from app.core.config import get_settings
from app.main import app


def test_password_hash_roundtrip():
    stored = security.hash_password("correct horse battery")
    assert stored.startswith("scrypt$")
    assert security.verify_password("correct horse battery", stored)
    assert not security.verify_password("wrong password", stored)


def test_verify_password_without_hash_is_false():
    assert not security.verify_password("anything", None)
    assert not security.verify_password("anything", "not-a-hash")


def test_session_token_roundtrip():
    user_id = uuid.uuid4()
    token = security.create_session_token(user_id, "hash")
    assert security.read_session_token(token) == (user_id, security.password_fingerprint("hash"))


def test_session_token_rejects_tampering():
    token = security.create_session_token(uuid.uuid4(), "hash")
    payload, _, sig = token.partition(".")
    other = security.create_session_token(uuid.uuid4(), "hash").partition(".")[0]
    assert security.read_session_token(f"{other}.{sig}") is None
    assert security.read_session_token(payload) is None
    assert security.read_session_token("garbage") is None


def test_session_token_expires(monkeypatch):
    token = security.create_session_token(uuid.uuid4(), "hash")
    later = time.time() + get_settings().session_ttl_seconds + 1
    monkeypatch.setattr(security.time, "time", lambda: later)
    assert security.read_session_token(token) is None


def test_protected_routes_need_a_session():
    client = TestClient(app)
    assert client.get("/api/v1/reviews").status_code == 401
    assert client.get("/api/v1/locations").status_code == 401
    assert client.get("/api/v1/auth/me").status_code == 401
    client.cookies.set(security.SESSION_COOKIE, "forged.token")
    assert client.get("/api/v1/reviews").status_code == 401


def test_logout_clears_cookie():
    response = TestClient(app).post("/api/v1/auth/logout")
    assert response.status_code == 204
    assert f"{security.SESSION_COOKIE}=" in response.headers["set-cookie"]
