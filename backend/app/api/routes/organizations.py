import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import CAN_ADMIN, CurrentAccess, DbSession
from app.core.config import get_settings
from app.models import Location, Membership, Organization, Review, Role
from app.pipeline import template_drafter
from app.schemas.settings import AiSettings, AlertRules

router = APIRouter(prefix="/organizations", tags=["organizations"])


class OrganizationOut(BaseModel):
    id: uuid.UUID
    name: str
    role: Role
    is_simulation: bool
    google_connected: bool
    ai_connected: bool  # an LLM is configured; otherwise drafts come from templates
    ai_settings: AiSettings
    alert_rules: AlertRules


class OrganizationPatch(BaseModel):
    name: str = Field(min_length=1, max_length=200)


class MemberOut(BaseModel):
    user_id: uuid.UUID
    email: str
    full_name: str | None
    role: Role
    joined_at: datetime


class PreviewIn(BaseModel):
    settings: AiSettings
    variant: int = Field(default=0, ge=0, le=1000)


class PreviewOut(BaseModel):
    review_id: uuid.UUID | None
    author: str
    rating: int
    language: str
    text: str
    topics: list[str]
    reply: str


def _org_out(org: Organization, role: Role) -> OrganizationOut:
    return OrganizationOut(
        id=org.id,
        name=org.name,
        role=role,
        is_simulation=org.is_simulation,
        google_connected=bool(org.google_refresh_token_enc),
        ai_connected=bool(get_settings().anthropic_api_key),
        ai_settings=AiSettings.model_validate(org.ai_settings or {}),
        alert_rules=AlertRules.model_validate(org.alert_rules or {}),
    )


def _get(db, access, org_id: uuid.UUID, allowed=None) -> tuple[Organization, Role]:
    role = access.require(org_id, allowed)
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(404, "Not found")
    return org, role


@router.get("/{org_id}", response_model=OrganizationOut)
def get_organization(org_id: uuid.UUID, db: DbSession, access: CurrentAccess):
    return _org_out(*_get(db, access, org_id))


@router.patch("/{org_id}", response_model=OrganizationOut)
def rename(org_id: uuid.UUID, body: OrganizationPatch, db: DbSession, access: CurrentAccess):
    org, role = _get(db, access, org_id, frozenset({Role.owner}))
    org.name = body.name.strip()
    db.commit()
    return _org_out(org, role)


@router.put("/{org_id}/ai-settings", response_model=OrganizationOut)
def save_ai_settings(org_id: uuid.UUID, body: AiSettings, db: DbSession, access: CurrentAccess):
    org, role = _get(db, access, org_id, CAN_ADMIN)
    org.ai_settings = body.model_dump()
    db.commit()
    return _org_out(org, role)


@router.put("/{org_id}/alert-rules", response_model=OrganizationOut)
def save_alert_rules(org_id: uuid.UUID, body: AlertRules, db: DbSession, access: CurrentAccess):
    org, role = _get(db, access, org_id, CAN_ADMIN)
    org.alert_rules = body.model_dump()
    db.commit()
    return _org_out(org, role)


@router.get("/{org_id}/members", response_model=list[MemberOut])
def members(org_id: uuid.UUID, db: DbSession, access: CurrentAccess):
    _get(db, access, org_id)
    rows = db.scalars(
        select(Membership)
        .where(Membership.organization_id == org_id)
        .options(selectinload(Membership.user))
        .order_by(Membership.created_at)
    )
    return [
        MemberOut(
            user_id=m.user.id,
            email=m.user.email,
            full_name=m.user.full_name,
            role=m.role,
            joined_at=m.created_at,
        )
        for m in rows
    ]


SAMPLE_FALLBACK = [
    (
        "Leilani K.",
        5,
        "Amazing staff and the food was delicious. We'll be back!",
        ["Staff", "Food & drinks"],
    ),
    ("Mark T.", 3, "Nice view, but we waited 40 minutes for a table.", ["Atmosphere", "Wait time"]),
    (
        "Sandra P.",
        1,
        "Our room was dirty and nobody at the front desk cared.",
        ["Cleanliness", "Rooms & stay"],
    ),
]


@router.post("/{org_id}/ai-settings/preview", response_model=list[PreviewOut])
def preview(org_id: uuid.UUID, body: PreviewIn, db: DbSession, access: CurrentAccess):
    """Replies to three of the organization's own recent reviews (5, 3 and 1-2 stars).

    Uses the template writer so typing in the settings costs nothing; with an LLM connected,
    real drafts follow the same settings but are worded freely.
    """
    _get(db, access, org_id)
    since = datetime.now(UTC) - timedelta(days=365)
    out: list[PreviewOut] = []
    for stars, fallback in zip(((5,), (3,), (1, 2)), SAMPLE_FALLBACK, strict=True):
        review = db.scalar(
            select(Review)
            .join(Location)
            .where(
                Location.organization_id == org_id,
                Review.star_rating.in_(stars),
                Review.comment.is_not(None),
                Review.review_created_at >= since,
            )
            .order_by(Review.review_created_at.desc())
            .limit(1)
        )
        if review is not None and len(review.translation or review.comment or "") < 600:
            author, rating = review.reviewer_display_name or "Guest", review.star_rating
            text, topics, language = (
                review.translation or review.comment,
                review.topics,
                review.language or "en",
            )
            rid = review.id
        else:
            author, rating, text, topics = fallback
            language, rid = "en", None
        reply = template_drafter.compose_reply(
            author=author,
            rating=rating,
            language=language,
            topics=topics,
            settings=body.settings,
            variant=body.variant,
        )
        out.append(
            PreviewOut(
                review_id=rid,
                author=author,
                rating=rating,
                language=language,
                text=text or "",
                topics=topics,
                reply=reply,
            )
        )
    return out


@router.post("/{org_id}/sync", status_code=202)
def sync(org_id: uuid.UUID, db: DbSession, access: CurrentAccess):
    """Fetch new reviews from Google now, instead of waiting for the next scheduled check."""
    from app.workers.tasks import sync_location_reviews

    org, _ = _get(db, access, org_id)
    if org.is_simulation:
        raise HTTPException(409, "Simulation data isn't connected to Google")
    if not org.google_refresh_token_enc:
        raise HTTPException(409, "Connect Google Business Profile first")
    locations = db.scalars(
        select(Location).where(
            Location.organization_id == org.id, Location.google_location_name.is_not(None)
        )
    ).all()
    for loc in locations:
        sync_location_reviews.delay(str(loc.id))
    return {"queued": len(locations)}
