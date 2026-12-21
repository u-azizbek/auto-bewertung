import uuid
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import CAN_EDIT, CAN_PUBLISH, Access, CurrentAccess, DbSession
from app.api.routes.dashboard import csv_response, review_csv_row
from app.api.scope import CurrentScope
from app.core.config import get_settings
from app.models import (
    DraftStatus,
    Location,
    ReplyDraft,
    ReplySource,
    Review,
    ReviewStatus,
    Role,
    User,
)
from app.pipeline.orchestrator import process_review
from app.schemas.review import (
    ApproveIn,
    BulkApproveIn,
    ManualReviewIn,
    ReviewOut,
    ReviewPage,
    TextIn,
)
from app.workers.tasks import process_review_task, publish_draft

router = APIRouter(prefix="/reviews", tags=["reviews"])

Tab = Literal["needs_reply", "drafted", "needs_manual", "published", "no_reply", "all"]
TAB_STATUSES: dict[str, tuple[ReviewStatus, ...]] = {
    "needs_reply": (
        ReviewStatus.new,
        ReviewStatus.processing,
        ReviewStatus.drafted,
        ReviewStatus.needs_manual,
        ReviewStatus.publish_failed,
    ),
    "drafted": (ReviewStatus.drafted,),
    "needs_manual": (ReviewStatus.needs_manual, ReviewStatus.publish_failed),
    "published": (ReviewStatus.published, ReviewStatus.approved),
    "no_reply": (ReviewStatus.unanswered, ReviewStatus.ignored),
}
Sort = Literal["newest", "oldest", "lowest", "highest"]


def _load_review(
    db: Session, access: Access, review_id: uuid.UUID, allowed: frozenset[Role] | None = None
) -> Review:
    """The review, if it belongs to one of the user's organizations; otherwise 404."""
    row = db.execute(
        select(Review, Location.organization_id)
        .join(Location, Review.location_id == Location.id)
        .where(Review.id == review_id)
        .options(selectinload(Review.drafts))
    ).first()
    if row is None:
        raise HTTPException(404, "Not found")
    access.require(row.organization_id, allowed)
    return row.Review


def _is_on_google(review: Review) -> bool:
    """Manual and simulation reviews exist only here; replies to them are never sent to Google."""
    return not review.google_review_name.startswith(("manual/", "sim/"))


def _filtered(
    scope,
    tab: Tab,
    rating: int | None,
    language: str | None,
    q: str | None,
):
    stmt = select(Review).where(Review.location_id.in_(scope.location_ids))
    if tab != "all":
        stmt = stmt.where(Review.status.in_(TAB_STATUSES[tab]))
    if rating:
        stmt = stmt.where(Review.star_rating == rating)
    if language:
        stmt = stmt.where(Review.language == language)
    if q and q.strip():
        needle = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Review.comment.ilike(needle),
                Review.translation.ilike(needle),
                Review.reviewer_display_name.ilike(needle),
            )
        )
    return stmt


def _ordered(stmt, sort: Sort):
    return stmt.order_by(
        {
            "newest": Review.review_created_at.desc(),
            "oldest": Review.review_created_at.asc(),
            "lowest": Review.star_rating.asc(),
            "highest": Review.star_rating.desc(),
        }[sort],
        Review.review_created_at.desc(),
    )


@router.get("", response_model=ReviewPage)
def list_reviews(
    db: DbSession,
    scope: CurrentScope,
    tab: Tab = "all",
    rating: Annotated[int | None, Query(ge=1, le=5)] = None,
    language: Annotated[str | None, Query(max_length=8)] = None,
    sentiment: Literal["positive", "neutral", "negative"] | None = None,
    q: Annotated[str | None, Query(max_length=200)] = None,
    sort: Sort = "newest",
    written: bool = False,
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
):
    stmt = _filtered(scope, tab, rating, language, q)
    if sentiment == "positive":
        stmt = stmt.where(Review.star_rating >= 4)
    elif sentiment == "neutral":
        stmt = stmt.where(Review.star_rating == 3)
    elif sentiment == "negative":
        stmt = stmt.where(Review.star_rating <= 2)
    if written:
        stmt = stmt.where(Review.comment.is_not(None))
    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    items = db.scalars(
        _ordered(stmt, sort).options(selectinload(Review.drafts)).offset(offset).limit(limit)
    ).all()

    by_status = dict(
        db.execute(
            select(Review.status, func.count())
            .where(Review.location_id.in_(scope.location_ids))
            .group_by(Review.status)
        ).all()
    )
    counts = {
        tab_: sum(by_status.get(s, 0) for s in statuses) for tab_, statuses in TAB_STATUSES.items()
    }
    counts["all"] = sum(by_status.values())
    return ReviewPage(items=items, total=total, counts=counts)


@router.get("/export.csv")
def export_reviews(
    db: DbSession,
    scope: CurrentScope,
    tab: Tab = "all",
    rating: Annotated[int | None, Query(ge=1, le=5)] = None,
    language: Annotated[str | None, Query(max_length=8)] = None,
    q: Annotated[str | None, Query(max_length=200)] = None,
    sort: Sort = "newest",
):
    names = {loc.id: loc.name for loc in scope.all_locations}
    stmt = _ordered(_filtered(scope, tab, rating, language, q), sort).limit(50_000)
    rows = (review_csv_row(r, names, scope.tz) for r in db.scalars(stmt))
    return csv_response("reviews.csv", rows)


@router.get("/{review_id}", response_model=ReviewOut)
def get_review(review_id: uuid.UUID, db: DbSession, access: CurrentAccess):
    return _load_review(db, access, review_id)


@router.post("/manual", response_model=ReviewOut, status_code=201)
def create_manual_review(body: ManualReviewIn, db: DbSession, access: CurrentAccess):
    """Inject a review by hand (dev/testing) and queue it for the AI pipeline."""
    location = db.get(Location, body.location_id)
    if location is None:
        raise HTTPException(404, "Not found")
    access.require(location.organization_id, CAN_EDIT)
    review = Review(
        location_id=body.location_id,
        google_review_name=f"manual/{uuid.uuid4()}",
        reviewer_display_name=body.reviewer_display_name,
        star_rating=body.star_rating,
        comment=body.comment,
        review_created_at=datetime.now(UTC),
        topics=[],
    )
    db.add(review)
    db.commit()
    process_review_task.delay(str(review.id))
    db.refresh(review)
    return review


def _pending_draft(review: Review) -> ReplyDraft | None:
    pending = [d for d in review.drafts if d.status == DraftStatus.pending]
    return pending[-1] if pending else None


def _redraft(db: Session, review: Review, force: bool) -> Review:
    """Reject open drafts and run the pipeline again; inline while drafting is template-based."""
    for d in review.drafts:
        if d.status == DraftStatus.pending:
            d.status = DraftStatus.rejected
    review.status = ReviewStatus.new
    review.route_reason = None
    db.commit()
    variant = len(review.drafts)
    if get_settings().anthropic_api_key:
        process_review_task.delay(str(review.id), variant)
    else:
        process_review(db, review.id, variant, force=force)
    db.refresh(review)
    return review


@router.post("/{review_id}/reprocess", status_code=202)
def reprocess(review_id: uuid.UUID, db: DbSession, access: CurrentAccess):
    review = _load_review(db, access, review_id, CAN_EDIT)
    _redraft(db, review, force=False)
    return {"queued": True}


@router.post("/{review_id}/regenerate", response_model=ReviewOut)
def regenerate(review_id: uuid.UUID, db: DbSession, access: CurrentAccess):
    """A new draft. Also "Draft with AI anyway" for reviews routed to a person (not legal ones)."""
    review = _load_review(db, access, review_id, CAN_EDIT)
    if review.status in (ReviewStatus.published, ReviewStatus.approved):
        raise HTTPException(409, "This review already has a reply")
    if "legal" in (review.route_reason or ""):
        raise HTTPException(409, "Reviews that mention legal action are never drafted by AI")
    return _redraft(db, review, force=True)


@router.post("/{review_id}/skip", response_model=ReviewOut)
def skip(review_id: uuid.UUID, db: DbSession, access: CurrentAccess):
    review = _load_review(db, access, review_id, CAN_EDIT)
    if review.status in (ReviewStatus.published, ReviewStatus.approved):
        raise HTTPException(409, "This review already has a reply")
    for d in review.drafts:
        if d.status == DraftStatus.pending:
            d.status = DraftStatus.rejected
    review.status = ReviewStatus.ignored
    db.commit()
    db.refresh(review)
    return review


@router.patch("/drafts/{draft_id}", response_model=ReviewOut)
def save_draft(draft_id: uuid.UUID, body: TextIn, db: DbSession, access: CurrentAccess):
    """Keep an edited draft for later, without publishing it."""
    draft = db.get(ReplyDraft, draft_id)
    if draft is None:
        raise HTTPException(404, "Not found")
    review = _load_review(db, access, draft.review_id, CAN_EDIT)
    if draft.status != DraftStatus.pending:
        raise HTTPException(409, "Draft is not pending")
    draft.final_text = body.text
    db.commit()
    db.refresh(review)
    return review


def _publish(
    db: Session, review: Review, draft: ReplyDraft, text: str, user: User, source: ReplySource
) -> None:
    draft.final_text = text
    draft.status = DraftStatus.approved
    draft.approved_by_id = user.id
    if _is_on_google(review):
        review.status = ReviewStatus.approved
        db.commit()
        publish_draft.delay(str(draft.id))
        return
    now = datetime.now(UTC)
    draft.status = DraftStatus.published
    draft.published_at = now
    review.status = ReviewStatus.published
    review.existing_reply = text
    review.replied_at = now
    review.reply_source = source
    review.replied_by = user.full_name or user.email
    db.commit()


def _source_for(draft: ReplyDraft, text: str) -> ReplySource:
    return ReplySource.ai if text.strip() == draft.generated_text.strip() else ReplySource.ai_edited


@router.post("/drafts/{draft_id}/approve", status_code=202)
def approve_draft(draft_id: uuid.UUID, body: ApproveIn, db: DbSession, access: CurrentAccess):
    draft = db.get(ReplyDraft, draft_id)
    if draft is None:
        raise HTTPException(404, "Not found")
    # Check access before the draft's state, so other organizations' drafts stay invisible.
    review = _load_review(db, access, draft.review_id, CAN_PUBLISH)
    if draft.status != DraftStatus.pending:
        raise HTTPException(409, "Draft is not pending")
    if not body.publish:
        draft.final_text = body.final_text
        draft.status = DraftStatus.approved
        draft.approved_by_id = access.user.id
        review.status = ReviewStatus.approved
        db.commit()
        return {"status": draft.status}
    _publish(db, review, draft, body.final_text, access.user, _source_for(draft, body.final_text))
    return {"status": draft.status}


@router.post("/drafts/approve")
def approve_many(body: BulkApproveIn, db: DbSession, access: CurrentAccess):
    """Publish several drafts as they are (the text last saved for each)."""
    published = 0
    for draft_id in body.draft_ids:
        draft = db.get(ReplyDraft, draft_id)
        if draft is None or draft.status != DraftStatus.pending:
            continue
        review = _load_review(db, access, draft.review_id, CAN_PUBLISH)
        text = draft.final_text or draft.generated_text
        _publish(db, review, draft, text, access.user, _source_for(draft, text))
        published += 1
    return {"published": published}


@router.post("/{review_id}/reply", response_model=ReviewOut)
def reply_manually(review_id: uuid.UUID, body: TextIn, db: DbSession, access: CurrentAccess):
    """Publish a reply written by a person."""
    review = _load_review(db, access, review_id, CAN_PUBLISH)
    if review.status in (ReviewStatus.published, ReviewStatus.approved):
        raise HTTPException(409, "This review already has a reply")
    for d in review.drafts:
        if d.status == DraftStatus.pending:
            d.status = DraftStatus.rejected
    draft = ReplyDraft(
        review_id=review.id,
        status=DraftStatus.pending,
        generated_text=body.text,
        model="human",
        prompt_version="-",
        guardrail_flags=[],
    )
    db.add(draft)
    db.flush()
    _publish(db, review, draft, body.text, access.user, ReplySource.manual)
    db.refresh(review)
    return review
