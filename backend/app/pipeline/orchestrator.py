"""Runs one review through the full pipeline and persists the outcome.

moderate -> sanitize PII -> persona prompt -> LLM -> restore PII -> guardrails -> draft
"""

import uuid

import anthropic
import structlog
from sqlalchemy.orm import Session

from app.analysis import text as analysis
from app.core.config import get_settings
from app.models import DraftStatus, Location, Organization, ReplyDraft, Review, ReviewStatus
from app.pipeline import guardrails, llm, moderation, personas, pii, template_drafter
from app.schemas.settings import AiSettings
from app.services.alerts import alerts_for_review

log = structlog.get_logger()

RETRYABLE_LLM_ERRORS = (
    anthropic.APIConnectionError,
    anthropic.RateLimitError,
    anthropic.InternalServerError,
)

_CONFIDENCE = {"high": 0.9, "medium": 0.6, "low": 0.3}


def process_review(
    db: Session, review_id: uuid.UUID, variant: int = 0, force: bool = False
) -> ReviewStatus:
    """force: a person asked for a draft, so skip the "send to a person" rules (not legal ones)."""
    review = db.get(Review, review_id)
    if review is None or review.status not in (ReviewStatus.new, ReviewStatus.processing):
        return review.status if review else ReviewStatus.ignored
    location = db.get(Location, review.location_id)
    assert location is not None
    org = db.get(Organization, location.organization_id)
    assert org is not None
    ai = AiSettings.model_validate(org.ai_settings or {})
    bound = log.bind(review_id=str(review.id), location_id=str(location.id))

    review.status = ReviewStatus.processing
    db.commit()
    _analyse(review)

    status = _route_and_draft(db, review, location, ai, variant, bound, force)
    alerts_for_review(db, org, location, review)
    db.commit()
    return status


def _analyse(review: Review) -> None:
    """Rule-based language, topics and phrases; the LLM may refine language and topics."""
    if review.language is None:
        review.language = analysis.detect_language(review.comment) if review.comment else "en"
    source = review.translation or review.comment
    if not review.topics:
        review.topics = analysis.detect_topics(source)
    review.phrases = analysis.extract_phrases(source).as_dict()
    review.sentiment = analysis.sentiment_score(review.star_rating)


def _template_draft(
    db: Session, review: Review, ai: AiSettings, variant: int, flags: list[str] | None = None
) -> ReviewStatus:
    text = template_drafter.compose_reply(
        author=review.reviewer_display_name,
        rating=review.star_rating,
        language=review.language,
        topics=review.topics,
        settings=ai,
        variant=variant,
    )
    flags = flags or []
    review.status = ReviewStatus.drafted
    review.route_reason = None
    db.add(
        ReplyDraft(
            review_id=review.id,
            status=DraftStatus.pending,
            generated_text=text,
            confidence=template_drafter.confidence_for(review.star_rating, flags),
            guardrail_flags=flags,
            model=template_drafter.MODEL_NAME,
            prompt_version=personas.PROMPT_VERSION,
        )
    )
    db.commit()
    return review.status


def _route_and_draft(
    db, review, location, ai: AiSettings, variant: int, bound, force: bool = False
) -> ReviewStatus:
    # 1. Route
    mod = moderation.moderate(review.comment, review.star_rating)
    if mod.route is moderation.Route.manual and not (
        force and "legal_or_threat" not in mod.reasons
    ):
        review.status = ReviewStatus.needs_manual
        review.route_reason = ",".join(mod.reasons)
        db.commit()
        bound.info("review.routed", route=mod.route, reasons=mod.reasons)
        return review.status
    if not force and ai.manual_below_stars and review.star_rating <= ai.manual_below_stars:
        review.status = ReviewStatus.needs_manual
        review.route_reason = "low_rating_rule"
        db.commit()
        return review.status
    # Rating-only reviews, and every review while no LLM is configured, get a template reply.
    if mod.route is moderation.Route.skip or not get_settings().anthropic_api_key:
        return _template_draft(db, review, ai, variant)

    # 2. Sanitize
    sanitized = pii.sanitize(review.comment or "", review.reviewer_display_name)

    # 3. Persona
    persona = personas.get_persona(location.persona_key)
    context = {**location.brand_context, **_style_context(ai)}
    system_prompt = personas.build_system_prompt(persona, location.name, context)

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


def _style_context(ai: AiSettings) -> dict[str, str]:
    """The organization's reply style, as extra lines in the system prompt."""
    out = {
        "reply tone": ai.tone,
        "reply length": ai.length,
        "reply language": "same as the review"
        if ai.reply_language == "match"
        else ai.reply_language,
    }
    if ai.sign_off.strip():
        out["sign-off"] = ai.sign_off.strip()
    if ai.business_context.strip():
        out["about the business"] = ai.business_context.strip()
    if ai.avoid_words:
        out["never use these words"] = ", ".join(ai.avoid_words)
    if ai.offer_contact and ai.contact_channel.strip():
        out["contact channel for unhappy customers"] = ai.contact_channel.strip()
    return out
