"""Sign in with Google (OpenID Connect, authorization code flow with PKCE).

Only asks for `openid email profile`. Connecting a Business Profile for reviews is a separate
consent with its own scope, see google_business.py.

The ID token comes straight from Google's token endpoint over TLS, in exchange for our client
secret, so its signature doesn't need checking (OpenID Connect Core 3.1.3.7). We still check
issuer, audience and expiry.
"""

import base64
import hashlib
import json
import time
from dataclasses import dataclass
from urllib.parse import urlencode

import httpx

from app.core.config import get_settings

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
ISSUERS = {"https://accounts.google.com", "accounts.google.com"}


class GoogleLoginError(Exception):
    pass


@dataclass(frozen=True)
class GoogleIdentity:
    sub: str
    email: str
    email_verified: bool
    name: str | None


def code_challenge(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode()).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()


def authorization_url(state: str, verifier: str) -> str:
    s = get_settings()
    params = {
        "client_id": s.google_client_id,
        "redirect_uri": s.google_login_redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "code_challenge": code_challenge(verifier),
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }
    return f"{AUTH_URL}?{urlencode(params)}"


def _claims(id_token: str) -> dict:
    try:
        payload = id_token.split(".")[1]
        return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    except (IndexError, ValueError) as e:
        raise GoogleLoginError("malformed ID token") from e


def exchange_code(code: str, verifier: str) -> GoogleIdentity:
    s = get_settings()
    try:
        r = httpx.post(
            TOKEN_URL,
            data={
                "code": code,
                "client_id": s.google_client_id,
                "client_secret": s.google_client_secret,
                "redirect_uri": s.google_login_redirect_uri,
                "grant_type": "authorization_code",
                "code_verifier": verifier,
            },
            timeout=15,
        )
        r.raise_for_status()
        id_token = r.json()["id_token"]
    except (httpx.HTTPError, KeyError, ValueError) as e:
        raise GoogleLoginError("code exchange failed") from e

    claims = _claims(id_token)
    if (
        claims.get("iss") not in ISSUERS
        or claims.get("aud") != s.google_client_id
        or int(claims.get("exp", 0)) < time.time()
        or not claims.get("sub")
        or not claims.get("email")
    ):
        raise GoogleLoginError("ID token failed validation")
    return GoogleIdentity(
        sub=str(claims["sub"]),
        email=str(claims["email"]).strip().lower(),
        email_verified=claims.get("email_verified") in (True, "true"),
        name=claims.get("name"),
    )
