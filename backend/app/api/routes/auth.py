from fastapi import APIRouter, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import CurrentUser, DbSession
from app.core import security
from app.core.config import get_settings
from app.models import Membership, User
from app.schemas.auth import LoginIn, MeOut, OrganizationMembershipOut

router = APIRouter(prefix="/auth", tags=["auth"])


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
            OrganizationMembershipOut(id=m.organization.id, name=m.organization.name, role=m.role)
            for m in memberships
        ],
    )


@router.post("/login", response_model=MeOut)
def login(body: LoginIn, response: Response, db: DbSession):
    email = body.email.strip().lower()
    user = db.scalar(select(User).where(func.lower(User.email) == email))
    # Same message for unknown email and wrong password, so accounts can't be probed.
    if not security.verify_password(body.password, user.password_hash if user else None):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    assert user is not None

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
