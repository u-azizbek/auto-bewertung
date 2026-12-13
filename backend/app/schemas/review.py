import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models import DraftStatus, ReviewStatus


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class LocationIn(BaseModel):
    organization_id: uuid.UUID
    name: str
    google_location_name: str | None = None
    default_language: str = "de"
    persona_key: str = "store_manager"
    brand_context: dict = Field(default_factory=dict)


class LocationOut(ORM):
    id: uuid.UUID
    organization_id: uuid.UUID
    name: str
    google_location_name: str | None
    persona_key: str
    brand_context: dict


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
    review_created_at: datetime
    drafts: list[DraftOut] = []


class ManualReviewIn(BaseModel):
    """Dev/testing: inject a review without Google."""

    location_id: uuid.UUID
    reviewer_display_name: str | None = "Max Mustermann"
    star_rating: int = Field(ge=1, le=5)
    comment: str


class ApproveIn(BaseModel):
    final_text: str = Field(min_length=1, max_length=4096)
    publish: bool = True
