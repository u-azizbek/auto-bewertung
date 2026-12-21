import uuid

from pydantic import BaseModel, Field

from app.models import Role
from app.schemas.settings import NotificationPrefs


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    # Upper bound keeps a single request from making scrypt hash megabytes.
    password: str = Field(min_length=1, max_length=1024)


class OrganizationMembershipOut(BaseModel):
    id: uuid.UUID
    name: str
    role: Role
    is_simulation: bool = False


class MeOut(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str | None
    organizations: list[OrganizationMembershipOut]
    notifications: NotificationPrefs = Field(default_factory=NotificationPrefs)


class MePatch(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=200)
    notifications: NotificationPrefs | None = None


# Deliberately loose: one "@" and a dot in the domain.
EMAIL_PATTERN = r"^[^@\s]+@[^@\s]+\.[^@\s]+$"
MIN_PASSWORD_LENGTH = 10


class SignupIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=200)
    organization_name: str = Field(min_length=1, max_length=200)
    email: str = Field(max_length=320, pattern=EMAIL_PATTERN)
    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=1024)
