import uuid

from pydantic import BaseModel, Field

from app.models import Role


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    # Upper bound keeps a single request from making scrypt hash megabytes.
    password: str = Field(min_length=1, max_length=1024)


class OrganizationMembershipOut(BaseModel):
    id: uuid.UUID
    name: str
    role: Role


class MeOut(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str | None
    organizations: list[OrganizationMembershipOut]
