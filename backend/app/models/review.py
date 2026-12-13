import enum
import uuid
from datetime import datetime

from sqlalchemy import DateTime, Enum, Float, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, IdMixin, TimestampMixin


class ReviewStatus(enum.StrEnum):
    new = "new"  # ingested, not yet processed
    processing = "processing"
    needs_manual = "needs_manual"  # routed away from the LLM (vulgar, injection, refusal...)
    drafted = "drafted"  # a draft awaits human approval
    approved = "approved"
    published = "published"
    publish_failed = "publish_failed"
    ignored = "ignored"


class DraftStatus(enum.StrEnum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"
    published = "published"


class Review(IdMixin, TimestampMixin, Base):
    __tablename__ = "reviews"

    location_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("locations.id", ondelete="CASCADE"), index=True
    )
    # Google review resource name — the idempotency key for ingestion.
    google_review_name: Mapped[str] = mapped_column(String(300), unique=True)
    reviewer_display_name: Mapped[str | None] = mapped_column(String(200))
    star_rating: Mapped[int] = mapped_column(Integer)
    comment: Mapped[str | None] = mapped_column(Text)
    language: Mapped[str | None] = mapped_column(String(8))
    review_created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    review_updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    status: Mapped[ReviewStatus] = mapped_column(
        Enum(ReviewStatus, name="review_status"), default=ReviewStatus.new, index=True
    )
    route_reason: Mapped[str | None] = mapped_column(String(100))

    # Analytics produced alongside the draft.
    sentiment: Mapped[float | None] = mapped_column(Float)  # -1..1
    topics: Mapped[list[str]] = mapped_column(JSONB, default=list)

    existing_reply: Mapped[str | None] = mapped_column(Text)

    drafts: Mapped[list["ReplyDraft"]] = relationship(
        back_populates="review", order_by="ReplyDraft.created_at"
    )


class ReplyDraft(IdMixin, TimestampMixin, Base):
    __tablename__ = "reply_drafts"

    review_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("reviews.id", ondelete="CASCADE"), index=True
    )
    status: Mapped[DraftStatus] = mapped_column(
        Enum(DraftStatus, name="draft_status"), default=DraftStatus.pending
    )
    generated_text: Mapped[str] = mapped_column(Text)
    # What a human actually approved; diff vs generated_text is our online quality signal.
    final_text: Mapped[str | None] = mapped_column(Text)
    confidence: Mapped[float | None] = mapped_column(Float)
    guardrail_flags: Mapped[list[str]] = mapped_column(JSONB, default=list)

    model: Mapped[str] = mapped_column(String(100))
    prompt_version: Mapped[str] = mapped_column(String(50))
    input_tokens: Mapped[int | None] = mapped_column(Integer)
    output_tokens: Mapped[int | None] = mapped_column(Integer)
    latency_ms: Mapped[int | None] = mapped_column(Integer)

    approved_by_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id"))
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    review: Mapped[Review] = relationship(back_populates="drafts")
