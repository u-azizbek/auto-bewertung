"""Password hashing and signed session tokens, using only the standard library.

Passwords: scrypt with a random salt per user.
Sessions: an HMAC-signed token in an HttpOnly cookie. The token carries a fingerprint of the
user's password hash, so changing the password signs the user out everywhere.
"""

import base64
import hashlib
import hmac
import json
import os
import time
import uuid
from functools import lru_cache

from app.core.config import get_settings

SESSION_COOKIE = "ab_session"

_SCRYPT_N, _SCRYPT_R, _SCRYPT_P = 2**15, 8, 1
_SCRYPT_MAXMEM = 64 * 1024 * 1024


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def _scrypt(password: str, salt: bytes, n: int, r: int, p: int) -> bytes:
    return hashlib.scrypt(
        password.encode(), salt=salt, n=n, r=r, p=p, maxmem=_SCRYPT_MAXMEM, dklen=32
    )


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = _scrypt(password, salt, _SCRYPT_N, _SCRYPT_R, _SCRYPT_P)
    return f"scrypt${_SCRYPT_N}${_SCRYPT_R}${_SCRYPT_P}${_b64(salt)}${_b64(digest)}"


@lru_cache
def _dummy_hash() -> str:
    return hash_password("dummy password for timing")


def verify_password(password: str, stored: str | None) -> bool:
    """Constant-ish time: an unknown user costs the same scrypt run as a known one."""
    try:
        algo, n, r, p, salt, digest = (stored or _dummy_hash()).split("$")
        if algo != "scrypt":
            return False
        candidate = _scrypt(password, _unb64(salt), int(n), int(r), int(p))
    except ValueError:
        return False
    return stored is not None and hmac.compare_digest(candidate, _unb64(digest))


def _sign(payload: str, purpose: str = "session") -> str:
    key = get_settings().secret_key.encode()
    message = purpose.encode() + b":" + payload.encode()
    return _b64(hmac.new(key, message, hashlib.sha256).digest())


def password_fingerprint(password_hash: str | None) -> str:
    return hashlib.sha256((password_hash or "").encode()).hexdigest()[:16]


def create_session_token(user_id: uuid.UUID, password_hash: str | None) -> str:
    data = {
        "sub": str(user_id),
        "pwf": password_fingerprint(password_hash),
        "exp": int(time.time()) + get_settings().session_ttl_seconds,
    }
    payload = _b64(json.dumps(data, separators=(",", ":")).encode())
    return f"{payload}.{_sign(payload)}"


def read_session_token(token: str) -> tuple[uuid.UUID, str] | None:
    """Returns (user id, password fingerprint) for a valid, unexpired token, else None."""
    payload, _, signature = token.partition(".")
    if not signature or not hmac.compare_digest(signature, _sign(payload)):
        return None
    try:
        data = json.loads(_unb64(payload))
        if int(data["exp"]) < time.time():
            return None
        return uuid.UUID(data["sub"]), str(data["pwf"])
    except (ValueError, KeyError, TypeError):
        return None


def sign_data(purpose: str, data: dict, ttl_seconds: int) -> str:
    """A short-lived signed token for `purpose` (e.g. the Google sign-in state cookie)."""
    body = {**data, "exp": int(time.time()) + ttl_seconds}
    payload = _b64(json.dumps(body, separators=(",", ":")).encode())
    return f"{payload}.{_sign(payload, purpose)}"


def read_signed(purpose: str, token: str) -> dict | None:
    """The data of a valid, unexpired token signed for the same purpose, else None."""
    payload, _, signature = token.partition(".")
    if not signature or not hmac.compare_digest(signature, _sign(payload, purpose)):
        return None
    try:
        data = json.loads(_unb64(payload))
        if int(data.pop("exp")) < time.time():
            return None
        return data
    except (ValueError, KeyError, TypeError, AttributeError):
        return None
