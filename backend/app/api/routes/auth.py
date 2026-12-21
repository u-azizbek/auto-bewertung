import logging
import secrets
from typing import Annotated
from urllib.parse import urlencode

from fastapi import APIRouter, Cookie, HTTPException, Query, Response, status
from fastapi.responses import RedirectResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import CurrentUser, DbSession
from app.core import security
from app.core.config import get_settings
from app.models import Membership, Organization, Role, User
from app.schemas.auth import LoginIn, MeOut, MePatch, OrganizationMembershipOut, SignupIn
from app.schemas.settings import NotificationPrefs
from app.services import google_login

log = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])

GOOGLE_STATE_COOKIE = "ab_google_login"
GOOGLE_STATE_PATH = "/api/v1/auth/google"
GOOGLE_STATE_TTL = 600


def _me(db: Session, user: User) -> MeOut:
    memberships = db.scalars(
        select(Membership)
        .where(Membership.user_id == user.id)
        .options(selectinload(Membership.organization))
    ).all()
    return MeOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        organizations=[
            OrganizationMembershipOut(
                id=m.organization.id,
                name=m.organization.name,
                role=m.role,
                is_simulation=m.organization.is_simulation,
            )
            for m in memberships
        ],
        notifications=NotificationPrefs.model_validate(
            (user.preferences or {}).get("notifications", {})
        ),
    )


def _start_session(response: Response, user: User) -> None:
    settings = get_settings()
    response.set_cookie(
        security.SESSION_COOKIE,
        security.create_session_token(user.id, user.password_hash),
        max_age=settings.session_ttl_seconds,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )


def _find_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(func.lower(User.email) == email))


def _create_owner(
    db: Session, *, email: str, full_name: str | None, organization_name: str, **fields
) -> User:
    """A new user who owns a new organization."""
    user = User(email=email, full_name=full_name, **fields)
    org = Organization(name=organization_name)
    db.add_all([user, org])
    db.flush()
    db.add(Membership(user_id=user.id, organization_id=org.id, role=Role.owner))
    return user


def _safe_next(next_path: str | None) -> str:
    """Only same-site paths, so `next` can't send people to another website."""
    ok = next_path and next_path.startswith("/") and not next_path.startswith(("//", "/\\"))
    return next_path if ok else "/dashboard"


@router.post("/login", response_model=MeOut)
def login(body: LoginIn, response: Response, db: DbSession):
    user = _find_by_email(db, body.email.strip().lower())
    # Same message for unknown email and wrong password, so accounts can't be probed.
    if not security.verify_password(body.password, user.password_hash if user else None):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    assert user is not None
    _start_session(response, user)
    return _me(db, user)


@router.post("/signup", response_model=MeOut, status_code=status.HTTP_201_CREATED)
def signup(body: SignupIn, response: Response, db: DbSession):
    email = body.email.strip().lower()
    full_name = body.full_name.strip()
    organization_name = body.organization_name.strip()
    if not full_name or not organization_name:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Name fields can't be blank")
    if _find_by_email(db, email):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")

    user = _create_owner(
        db,
        email=email,
        full_name=full_name,
        organization_name=organization_name,
        password_hash=security.hash_password(body.password),
    )
    db.commit()
    _start_session(response, user)
    return _me(db, user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout() -> Response:
    response = Response(status_code=status.HTTP_204_NO_CONTENT)
    response.delete_cookie(
        security.SESSION_COOKIE,
        httponly=True,
        secure=get_settings().cookie_secure,
        samesite="lax",
        path="/",
    )
    return response


@router.get("/me", response_model=MeOut)
def me(user: CurrentUser, db: DbSession):
    return _me(db, user)


@router.patch("/me", response_model=MeOut)
def update_me(body: MePatch, user: CurrentUser, db: DbSession):
    if body.full_name is not None:
        user.full_name = body.full_name.strip()
    if body.notifications is not None:
        user.preferences = {
            **(user.preferences or {}),
            "notifications": body.notifications.model_dump(),
        }
    db.commit()
    return _me(db, user)


# --- Sign in with Google ------------------------------------------------------------------
# Both endpoints are reached through the website's /api/* proxy, so the redirects below are
# relative to the website and the session cookie belongs to it.


def _back_to_login(error: str, next_path: str = "/dashboard") -> RedirectResponse:
    query = {"error": error}
    if next_path != "/dashboard":
        query["next"] = next_path
    response = RedirectResponse(f"/login?{urlencode(query)}", status.HTTP_302_FOUND)
    response.delete_cookie(GOOGLE_STATE_COOKIE, path=GOOGLE_STATE_PATH)
    return response


@router.get("/google/start")
def google_start(next: Annotated[str | None, Query()] = None):
    next_path = _safe_next(next)
    settings = get_settings()
    if not settings.google_login_enabled:
        return _back_to_login("google_unavailable", next_path)

    state = secrets.token_urlsafe(24)
    verifier = secrets.token_urlsafe(48)
    response = RedirectResponse(
        google_login.authorization_url(state, verifier), status.HTTP_302_FOUND
    )
    response.set_cookie(
        GOOGLE_STATE_COOKIE,
        security.sign_data(
            "google-login",
            {"state": state, "verifier": verifier, "next": next_path},
            GOOGLE_STATE_TTL,
        ),
        max_age=GOOGLE_STATE_TTL,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",  # sent on the top-level redirect back from Google
        path=GOOGLE_STATE_PATH,
    )
    return response


@router.get("/google/callback")
def google_callback(
    db: DbSession,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    saved: Annotated[str | None, Cookie(alias=GOOGLE_STATE_COOKIE)] = None,
):
    data = security.read_signed("google-login", saved) if saved else None
    if data is None:
        return _back_to_login("google_expired")
    next_path = _safe_next(data.get("next"))
    if error:  # e.g. the person pressed Cancel on Google's screen
        return _back_to_login("google_cancelled", next_path)
    if not code or not state or not secrets.compare_digest(state, str(data.get("state"))):
        return _back_to_login("google_expired", next_path)

    try:
        identity = google_login.exchange_code(code, str(data["verifier"]))
    except google_login.GoogleLoginError:
        log.warning("google sign-in failed", exc_info=True)
        return _back_to_login("google_failed", next_path)

    user = db.scalar(select(User).where(User.google_sub == identity.sub))
    if user is None:
        if not identity.email_verified:
            return _back_to_login("google_unverified", next_path)
        user = _find_by_email(db, identity.email)
        if user is not None:
            # Google has confirmed this person owns the address: link the accounts.
            user.google_sub = identity.sub
            if not user.full_name and identity.name:
                user.full_name = identity.name
        else:
            name = identity.name or identity.email.split("@")[0]
            user = _create_owner(
                db,
                email=identity.email,
                full_name=identity.name,
                organization_name=f"{name}'s business",
                google_sub=identity.sub,
            )
        db.commit()

    response = RedirectResponse(next_path, status.HTTP_302_FOUND)
    response.delete_cookie(GOOGLE_STATE_COOKIE, path=GOOGLE_STATE_PATH)
    _start_session(response, user)
    return response
