import uuid
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import security
from app.db.session import get_db
from app.models import Membership, Role, User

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


# --- Organization access ------------------------------------------------------------------

# Who may do what inside an organization.
CAN_PUBLISH = frozenset({Role.owner, Role.manager})  # approve and publish replies
CAN_EDIT = frozenset({Role.owner, Role.manager, Role.agent})  # add or re-run reviews
CAN_ADMIN = frozenset({Role.owner, Role.manager})  # manage locations


class Access:
    """The signed-in user plus their role in each organization they belong to."""

    def __init__(self, user: User, roles: dict[uuid.UUID, Role]):
        self.user = user
        self.roles = roles

    @property
    def org_ids(self) -> list[uuid.UUID]:
        return list(self.roles)

    def require(self, org_id: uuid.UUID, allowed: frozenset[Role] | None = None) -> Role:
        """404 outside the user's organizations (so nothing leaks), 403 for a too-low role."""
        role = self.roles.get(org_id)
        if role is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found")
        if allowed is not None and role not in allowed:
            raise HTTPException(
                status.HTTP_403_FORBIDDEN, "Your role in this organization doesn't allow this"
            )
        return role


def get_access(user: CurrentUser, db: DbSession) -> Access:
    rows = db.execute(
        select(Membership.organization_id, Membership.role).where(Membership.user_id == user.id)
    ).all()
    return Access(user, {org_id: role for org_id, role in rows})


CurrentAccess = Annotated[Access, Depends(get_access)]
