import uuid
from datetime import UTC, datetime

import httpx
import structlog
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app.core.crypto import decrypt
from app.db.session import SessionLocal
from app.models import (
    DraftStatus,
    Location,
    Organization,
    ReplyDraft,
    ReplySource,
    Review,
    ReviewStatus,
    User,
)
from app.pipeline.orchestrator import RETRYABLE_LLM_ERRORS, process_review
from app.services.google_business import GoogleBusinessClient
from app.workers.celery_app import celery_app

log = structlog.get_logger()


@celery_app.task(
    autoretry_for=RETRYABLE_LLM_ERRORS,
    retry_backoff=True,
    max_retries=5,
)
def process_review_task(review_id: str, variant: int = 0) -> str:
    with SessionLocal() as db:
        return process_review(db, uuid.UUID(review_id), variant).value


@celery_app.task
def poll_all_locations() -> None:
    with SessionLocal() as db:
        ids = db.scalars(select(Location.id).where(Location.google_location_name.is_not(None)))
        for location_id in ids:
            sync_location_reviews.delay(str(location_id))


@celery_app.task(autoretry_for=(httpx.HTTPError,), retry_backoff=True, max_retries=3)
def sync_location_reviews(location_id: str) -> int:
    """Upsert reviews for one location and enqueue new unanswered ones."""
    with SessionLocal() as db:
        location = db.get(Location, uuid.UUID(location_id))
        org = db.get(Organization, location.organization_id) if location else None
        if not location or not org or not org.google_refresh_token_enc:
            return 0
        client = GoogleBusinessClient(decrypt(org.google_refresh_token_enc))
        new_ids: list[uuid.UUID] = []
        for gr in client.list_reviews(location.google_location_name):
            stmt = (
                insert(Review)
                .values(
                    id=uuid.uuid4(),
                    location_id=location.id,
                    google_review_name=gr.name,
                    reviewer_display_name=gr.reviewer_display_name,
                    star_rating=gr.star_rating,
                    comment=gr.comment,
                    review_created_at=gr.create_time,
                    review_updated_at=gr.update_time,
                    existing_reply=gr.existing_reply,
                    status=ReviewStatus.ignored if gr.existing_reply else ReviewStatus.new,
                    topics=[],
                )
                .on_conflict_do_nothing(index_elements=["google_review_name"])
                .returning(Review.id, Review.status)
            )
            row = db.execute(stmt).first()
            if row and row.status == ReviewStatus.new:
                new_ids.append(row.id)
        db.commit()
    for rid in new_ids:
        process_review_task.delay(str(rid))
    log.info("location.synced", location_id=location_id, new=len(new_ids))
    return len(new_ids)


@celery_app.task(autoretry_for=(httpx.HTTPError,), retry_backoff=True, max_retries=5)
def publish_draft(draft_id: str) -> None:
    with SessionLocal() as db:
        draft = db.get(ReplyDraft, uuid.UUID(draft_id))
        if draft is None or draft.status != DraftStatus.approved:
            return
        review = db.get(Review, draft.review_id)
        location = db.get(Location, review.location_id)
        org = db.get(Organization, location.organization_id)
        client = GoogleBusinessClient(decrypt(org.google_refresh_token_enc))
        try:
            client.put_reply(review.google_review_name, draft.final_text or draft.generated_text)
        except httpx.HTTPStatusError:
            review.status = ReviewStatus.publish_failed
            db.commit()
            raise
        draft.status = DraftStatus.published
        draft.published_at = datetime.now(UTC)
        text = draft.final_text or draft.generated_text
        review.status = ReviewStatus.published
        review.existing_reply = text
        review.replied_at = draft.published_at
        if draft.model == "human":
            review.reply_source = ReplySource.manual
        elif text.strip() == draft.generated_text.strip():
            review.reply_source = ReplySource.ai
        else:
            review.reply_source = ReplySource.ai_edited
        approver = db.get(User, draft.approved_by_id) if draft.approved_by_id else None
        review.replied_by = (approver.full_name or approver.email) if approver else None
        db.commit()


@celery_app.task
def scan_alerts() -> None:
    """Rating drops, drafts waiting too long, best location: for every organization."""
    from app.services.alerts import scan_organization

    with SessionLocal() as db:
        for org in db.scalars(select(Organization)).all():
            scan_organization(db, org)
            db.commit()
