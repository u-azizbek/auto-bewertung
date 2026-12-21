import enum
import uuid
from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdMixin, TimestampMixin


class AlertKind(enum.StrEnum):
    critical = "critical"
    warning = "warning"
    info = "info"
    good = "good"


class Alert(IdMixin, TimestampMixin, Base):
    """Something in an organization that needs attention (low rating, review for a person...)."""

    __tablename__ = "alerts"
    __table_args__ = (Index("ix_alerts_org_created", "organization_id", "created_at"),)

    organization_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("organizations.id", ondelete="CASCADE")
    )
    location_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("locations.id", ondelete="CASCADE")
    )
    review_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("reviews.id", ondelete="CASCADE")
    )
    kind: Mapped[AlertKind] = mapped_column(Enum(AlertKind, name="alert_kind"))
    # Stable type, e.g. "low_rating", so rules can switch it off and duplicates are avoided.
    rule: Mapped[str] = mapped_column(String(50))
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text)
    href: Mapped[str | None] = mapped_column(String(300))
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
