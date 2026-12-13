import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import CurrentUser, DbSession
from app.models import DraftStatus, ReplyDraft, Review, ReviewStatus
from app.schemas.review import ApproveIn, ManualReviewIn, ReviewOut
from app.workers.tasks import process_review_task, publish_draft

router = APIRouter(prefix="/reviews", tags=["reviews"])


@router.get("", response_model=list[ReviewOut])
def list_reviews(
    db: DbSession,
    status: ReviewStatus | None = None,
    location_id: uuid.UUID | None = None,
    limit: Annotated[int, Query(le=200)] = 50,
):
    stmt = select(Review).options(selectinload(Review.drafts))
    if status:
        stmt = stmt.where(Review.status == status)
    if location_id:
        stmt = stmt.where(Review.location_id == location_id)
    return db.scalars(stmt.order_by(Review.review_created_at.desc()).limit(limit)).all()


@router.get("/{review_id}", response_model=ReviewOut)
def get_review(review_id: uuid.UUID, db: DbSession):
    review = db.get(Review, review_id, options=[selectinload(Review.drafts)])
    if not review:
        raise HTTPException(404)
    return review


@router.post("/manual", response_model=ReviewOut, status_code=201)
def create_manual_review(body: ManualReviewIn, db: DbSession):
    """Inject a review by hand (dev/testing) and queue it for the AI pipeline."""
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


@router.post("/{review_id}/reprocess", status_code=202)
def reprocess(review_id: uuid.UUID, db: DbSession):
    review = db.get(Review, review_id)
    if not review:
        raise HTTPException(404)
    review.status = ReviewStatus.new
    db.commit()
    process_review_task.delay(str(review.id))
    return {"queued": True}


@router.post("/drafts/{draft_id}/approve", status_code=202)
def approve_draft(draft_id: uuid.UUID, body: ApproveIn, db: DbSession, user: CurrentUser):
    # TODO(rbac): require Role.manager in the review's organization.
    draft = db.get(ReplyDraft, draft_id)
    if not draft or draft.status != DraftStatus.pending:
        raise HTTPException(409, "Draft is not pending")
    draft.final_text = body.final_text
    draft.status = DraftStatus.approved
    draft.approved_by_id = user.id
    review = db.get(Review, draft.review_id)
    review.status = ReviewStatus.approved
    db.commit()
    if body.publish and not review.google_review_name.startswith("manual/"):
        publish_draft.delay(str(draft.id))
    return {"status": draft.status}
