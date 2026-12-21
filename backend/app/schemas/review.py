import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.models import DraftStatus, ReplySource, ReviewStatus


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class LocationIn(BaseModel):
    organization_id: uuid.UUID
    name: str = Field(min_length=1, max_length=200)
    city: str | None = Field(default=None, max_length=200)
    address: str | None = Field(default=None, max_length=300)
    google_location_name: str | None = Field(default=None, max_length=200)
    default_language: str = Field(default="de", max_length=10)
    persona_key: Literal["store_manager", "customer_success", "formal"] = "store_manager"
    brand_context: dict = Field(default_factory=dict)


class LocationOut(ORM):
    id: uuid.UUID
    organization_id: uuid.UUID
    name: str
    city: str | None = None
    address: str | None = None
    google_location_name: str | None
    persona_key: str
    auto_publish_enabled: bool = False
    last_synced_at: datetime | None = None
    brand_context: dict


class LocationStatsOut(LocationOut):
    connected: bool
    review_count: int
    avg_rating: float | None
    avg_rating_90d: float | None
    waiting: int
    response_rate_30d: float


class LocationPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    city: str | None = Field(default=None, max_length=120)
    address: str | None = Field(default=None, max_length=300)
    persona_key: str | None = Field(
        default=None, pattern="^(store_manager|customer_success|formal)$"
    )
    auto_publish_enabled: bool | None = None


class DraftOut(ORM):
    id: uuid.UUID
    status: DraftStatus
    generated_text: str
    final_text: str | None
    confidence: float | None
    guardrail_flags: list[str]
    model: str
    prompt_version: str
    latency_ms: int | None
    created_at: datetime


class ReviewOut(ORM):
    id: uuid.UUID
    location_id: uuid.UUID
    reviewer_display_name: str | None
    star_rating: int
    comment: str | None
    language: str | None
    status: ReviewStatus
    route_reason: str | None
    sentiment: float | None
    topics: list[str]
    phrases: dict = Field(default_factory=dict)
    translation: str | None = None
    review_created_at: datetime
    existing_reply: str | None = None
    replied_at: datetime | None = None
    reply_source: ReplySource | None = None
    replied_by: str | None = None
    drafts: list[DraftOut] = []


class ReviewPage(BaseModel):
    items: list[ReviewOut]
    total: int
    counts: dict[str, int]


class TextIn(BaseModel):
    text: str = Field(min_length=1, max_length=4096)


class BulkApproveIn(BaseModel):
    draft_ids: list[uuid.UUID] = Field(min_length=1, max_length=200)


class ManualReviewIn(BaseModel):
    """Dev/testing: inject a review without Google."""

    location_id: uuid.UUID
    reviewer_display_name: str | None = "Max Mustermann"
    star_rating: int = Field(ge=1, le=5)
    comment: str


class ApproveIn(BaseModel):
    final_text: str = Field(min_length=1, max_length=4096)
    publish: bool = True
