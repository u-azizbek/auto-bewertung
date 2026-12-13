"""Runs one review through the full pipeline and persists the outcome.

moderate -> sanitize PII -> persona prompt -> LLM -> restore PII -> guardrails -> draft
"""

import uuid

import anthropic
import structlog
from sqlalchemy.orm import Session

from app.models import DraftStatus, Location, ReplyDraft, Review, ReviewStatus
from app.pipeline import guardrails, llm, moderation, personas, pii

log = structlog.get_logger()

RETRYABLE_LLM_ERRORS = (
    anthropic.APIConnectionError,
    anthropic.RateLimitError,
    anthropic.InternalServerError,
)

_CONFIDENCE = {"high": 0.9, "medium": 0.6, "low": 0.3}


def process_review(db: Session, review_id: uuid.UUID) -> ReviewStatus:
    review = db.get(Review, review_id)
    if review is None or review.status not in (ReviewStatus.new, ReviewStatus.processing):
        return review.status if review else ReviewStatus.ignored
    location = db.get(Location, review.location_id)
    assert location is not None
    bound = log.bind(review_id=str(review.id), location_id=str(location.id))

    review.status = ReviewStatus.processing
    db.commit()

    # 1. Route
    mod = moderation.moderate(review.comment, review.star_rating)
    if mod.route is not moderation.Route.llm:
        # Route.skip (rating-only) also goes to a human for now; template replies come later.
        review.status = ReviewStatus.needs_manual
        review.route_reason = ",".join(mod.reasons)
        db.commit()
        bound.info("review.routed", route=mod.route, reasons=mod.reasons)
        return review.status

    # 2. Sanitize
    sanitized = pii.sanitize(review.comment or "", review.reviewer_display_name)

    # 3. Persona
    persona = personas.get_persona(location.persona_key)
    system_prompt = personas.build_system_prompt(persona, location.name, location.brand_context)

    # 4. Generate
    try:
        gen = llm.generate_draft(system_prompt, sanitized.text, review.star_rating)
    except RETRYABLE_LLM_ERRORS:
        raise  # the Celery task retries with backoff
    except Exception:
        # Bad credentials, invalid request, schema mismatch...: never leave it stuck.
        review.status = ReviewStatus.needs_manual
        review.route_reason = "pipeline_error"
        db.commit()
        bound.exception("review.llm_failed")
        return review.status
    if gen.refused or gen.output is None:
        review.status = ReviewStatus.needs_manual
        review.route_reason = "llm_refusal"
        db.commit()
        bound.warning("review.llm_refused")
        return review.status

    out = gen.output
    # 5. Guardrails (checked on the placeholder text, then PII restored)
    checks = guardrails.check_reply(out.reply, set(sanitized.mapping), location.brand_context)
    reply_text = sanitized.restore(out.reply)

    review.language = out.language
    review.sentiment = out.sentiment
    review.topics = out.topics
    review.status = ReviewStatus.drafted if checks.passed else ReviewStatus.needs_manual
    if not checks.passed:
        review.route_reason = "guardrail:" + ",".join(checks.blocking)

    confidence = _CONFIDENCE[out.confidence] - 0.1 * len(checks.soft)
    db.add(
        ReplyDraft(
            review_id=review.id,
            status=DraftStatus.pending,
            generated_text=reply_text,
            confidence=max(confidence, 0.0),
            guardrail_flags=checks.flags,
            model=gen.model,
            prompt_version=personas.PROMPT_VERSION,
            input_tokens=gen.input_tokens,
            output_tokens=gen.output_tokens,
            latency_ms=gen.latency_ms,
        )
    )
    db.commit()
    bound.info(
        "review.drafted",
        status=review.status,
        flags=checks.flags,
        latency_ms=gen.latency_ms,
        tokens=gen.input_tokens + gen.output_tokens,
    )
    return review.status
