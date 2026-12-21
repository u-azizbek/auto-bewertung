import enum
import uuid
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, IdMixin, TimestampMixin


class Role(enum.StrEnum):
    owner = "owner"
    manager = "manager"  # can approve/publish replies
    agent = "agent"  # can edit drafts, cannot publish
    viewer = "viewer"


class Organization(IdMixin, TimestampMixin, Base):
    __tablename__ = "organizations"

    name: Mapped[str] = mapped_column(String(200))
    # Encrypted (Fernet) Google OAuth refresh token for the Business Profile account.
    google_refresh_token_enc: Mapped[str | None] = mapped_column(Text)
    google_account_id: Mapped[str | None] = mapped_column(String(100))
    # Reply style for the AI (tone, sign-off, words to avoid...), see schemas/settings.py.
    ai_settings: Mapped[dict] = mapped_column(JSONB, default=dict)
    # Which events create alerts, see schemas/settings.py.
    alert_rules: Mapped[dict] = mapped_column(JSONB, default=dict)
    # Filled with the public review dataset for demos, not connected to Google.
    is_simulation: Mapped[bool] = mapped_column(default=False)

    locations: Mapped[list["Location"]] = relationship(back_populates="organization")
    memberships: Mapped[list["Membership"]] = relationship(back_populates="organization")


class User(IdMixin, TimestampMixin, Base):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(320), unique=True, index=True)
    full_name: Mapped[str | None] = mapped_column(String(200))
    password_hash: Mapped[str | None] = mapped_column(String(255))
    # Google account id ("sub") for users who sign in with Google.
    google_sub: Mapped[str | None] = mapped_column(String(255), unique=True)
    # Personal settings, e.g. which emails to receive.
    preferences: Mapped[dict] = mapped_column(JSONB, default=dict)

    memberships: Mapped[list["Membership"]] = relationship(back_populates="user")


class Membership(IdMixin, TimestampMixin, Base):
    __tablename__ = "memberships"
    __table_args__ = (UniqueConstraint("user_id", "organization_id"),)

    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    organization_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE")
    )
    role: Mapped[Role] = mapped_column(Enum(Role, name="role"), default=Role.agent)

    user: Mapped[User] = relationship(back_populates="memberships")
    organization: Mapped[Organization] = relationship(back_populates="memberships")


class Location(IdMixin, TimestampMixin, Base):
    __tablename__ = "locations"

    organization_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(200))
    city: Mapped[str | None] = mapped_column(String(120))
    address: Mapped[str | None] = mapped_column(String(300))
    last_synced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # Google Business Profile resource name, e.g. "accounts/123/locations/456".
    google_location_name: Mapped[str | None] = mapped_column(String(200), unique=True)
    default_language: Mapped[str] = mapped_column(String(8), default="de")
    persona_key: Mapped[str] = mapped_column(String(50), default="store_manager")
    # Brand voice, sign-off, facts the model may mention (opening hours, contact channel...).
    brand_context: Mapped[dict] = mapped_column(JSONB, default=dict)
    auto_publish_enabled: Mapped[bool] = mapped_column(default=False)

    organization: Mapped[Organization] = relationship(back_populates="locations")
