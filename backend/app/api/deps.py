from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core import security
from app.db.session import get_db
from app.models import User

DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(
    db: DbSession,
    session: Annotated[str | None, Cookie(alias=security.SESSION_COOKIE)] = None,
) -> User:
    claims = security.read_session_token(session) if session else None
    user = db.get(User, claims[0]) if claims else None
    # A password change invalidates every session issued before it.
    if user is None or security.password_fingerprint(user.password_hash) != claims[1]:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not signed in")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
