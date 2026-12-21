"""Creates alerts for an organization, respecting its alert rules and avoiding duplicates."""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Alert, AlertKind, Location, Organization, Review, ReviewStatus
from app.schemas.settings import AlertRules

ROUTE_LABELS = {
    "legal_or_threat": "Mentions legal action",
    "prompt_injection": "Possible prompt injection",
    "vulgarity": "Offensive language",
    "low_rating_rule": "Low rating: answered by a person",
    "llm_refusal": "AI declined to draft",
    "pipeline_error": "AI drafting failed",
    "guardrail:monetary_commitment": "Draft held back: offered money",
    "guardrail:unapproved_contact_info": "Draft held back: contact details",
}


def route_label(reason: str | None) -> str:
    if not reason:
        return "Needs a person"
    first = reason.split(",")[0]
    return ROUTE_LABELS.get(first) or ROUTE_LABELS.get(reason) or "Needs a person"


def rules_for(org: Organization) -> AlertRules:
    return AlertRules.model_validate(org.alert_rules or {})


def raise_alert(
    db: Session,
    *,
    org: Organization,
    rule: str,
    kind: AlertKind,
    title: str,
    body: str,
    href: str | None = None,
    location_id: uuid.UUID | None = None,
    review_id: uuid.UUID | None = None,
) -> Alert | None:
    if not getattr(rules_for(org), rule, True):
        return None
    if review_id is not None:
        exists = db.scalar(
            select(Alert.id).where(Alert.review_id == review_id, Alert.rule == rule).limit(1)
        )
        if exists:
            return None
    alert = Alert(
        organization_id=org.id,
        location_id=location_id,
        review_id=review_id,
        kind=kind,
        rule=rule,
        title=title,
        body=body,
        href=href,
    )
    db.add(alert)
    return alert


def _who(review: Review) -> str:
    return review.reviewer_display_name or "A customer"


def alerts_for_review(db: Session, org: Organization, location: Location, review: Review) -> None:
    """Called after a review has been routed or drafted."""
    href = f"/dashboard/inbox?review={review.id}"
    if review.status.value == "needs_manual":
        raise_alert(
            db,
            org=org,
            rule="needs_person",
            kind=AlertKind.critical
            if "legal" in (review.route_reason or "")
            else AlertKind.warning,
            title=f"{route_label(review.route_reason)} at {location.name}",
            body=f"{_who(review)} left a {review.star_rating}-star review that needs a person to reply.",
            href=href,
            location_id=location.id,
            review_id=review.id,
        )
    elif review.star_rating <= 2:
        raise_alert(
            db,
            org=org,
            rule="low_rating",
            kind=AlertKind.warning,
            title=f"{review.star_rating}-star review at {location.name}",
            body=f"{_who(review)}: “{(review.translation or review.comment or 'No text')[:160]}”",
            href=href,
            location_id=location.id,
            review_id=review.id,
        )


# --- Periodic checks (daily beat task, and after a simulation import) -----------------------


def _recent_alert_exists(
    db: Session, org: Organization, rule: str, since: datetime, location_id=None
) -> bool:
    stmt = select(Alert.id).where(
        Alert.organization_id == org.id, Alert.rule == rule, Alert.created_at >= since
    )
    if location_id is not None:
        stmt = stmt.where(Alert.location_id == location_id)
    return db.scalar(stmt.limit(1)) is not None


def scan_organization(db: Session, org: Organization, now: datetime | None = None) -> None:
    now = now or datetime.now(UTC)
    locations = db.scalars(select(Location).where(Location.organization_id == org.id)).all()

    def avg(location_id, start, end):
        return db.execute(
            select(func.avg(Review.star_rating), func.count()).where(
                Review.location_id == location_id,
                Review.review_created_at >= start,
                Review.review_created_at < end,
            )
        ).one()

    best: tuple[float, Location] | None = None
    for loc in locations:
        cur, n_cur = avg(loc.id, now - timedelta(days=30), now)
        prev, n_prev = avg(loc.id, now - timedelta(days=60), now - timedelta(days=30))
        if (
            cur is not None
            and prev is not None
            and n_cur >= 5
            and n_prev >= 5
            and float(prev) - float(cur) >= 0.2
            and not _recent_alert_exists(db, org, "rating_drop", now - timedelta(days=7), loc.id)
        ):
            raise_alert(
                db,
                org=org,
                rule="rating_drop",
                kind=AlertKind.warning,
                title=f"Rating dropping at {loc.name}",
                body=(
                    f"The 30-day average fell from {float(prev):.2f} to {float(cur):.2f} stars "
                    f"({n_cur} reviews). Check the insights for what customers mention."
                ),
                href="/dashboard/insights",
                location_id=loc.id,
            )
        q90, n90 = avg(loc.id, now - timedelta(days=90), now)
        if q90 is not None and n90 >= 10 and (best is None or float(q90) > best[0]):
            best = (float(q90), loc)

    if (
        best
        and best[0] >= 4.5
        and not _recent_alert_exists(db, org, "milestone", now - timedelta(days=30))
    ):
        raise_alert(
            db,
            org=org,
            rule="milestone",
            kind=AlertKind.good,
            title=f"{best[1].name} is your best-rated location",
            body=f"Its 90-day average is {best[0]:.2f} stars, the highest across your locations.",
            href="/dashboard/locations",
            location_id=best[1].id,
        )

    waiting = db.scalar(
        select(func.count(Review.id))
        .join(Location)
        .where(
            Location.organization_id == org.id,
            Review.status == ReviewStatus.drafted,
            Review.review_created_at < now - timedelta(hours=24),
        )
    )
    if waiting and not _recent_alert_exists(db, org, "drafts_waiting", now - timedelta(hours=20)):
        raise_alert(
            db,
            org=org,
            rule="drafts_waiting",
            kind=AlertKind.info,
            title=f"{waiting} {'draft is' if waiting == 1 else 'drafts are'} waiting for approval",
            body="Some have waited more than a day. Replies within 24 hours win back unhappy customers more often.",
            href="/dashboard/approvals",
        )
