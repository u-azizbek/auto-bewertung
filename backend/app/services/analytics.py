"""Dashboard numbers: summaries, time series, topics and phrases for a set of locations.

Rows are loaded once per request (only the columns needed, only the time window needed) and
aggregated in Python, so every chart on a page agrees with every other. An organization with
tens of thousands of reviews per year is still a few thousand rows per window.
"""

import statistics
import uuid
from collections import Counter
from dataclasses import dataclass
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.analysis.text import TOPICS, sentiment_label
from app.models import Review, ReviewStatus

DAY = timedelta(days=1)
MIN_TREND = 5
RANGES = {"7d": 7, "30d": 30, "90d": 90, "12m": 365}
NEEDS_REPLY = (
    ReviewStatus.new,
    ReviewStatus.processing,
    ReviewStatus.drafted,
    ReviewStatus.needs_manual,
)


@dataclass(slots=True)
class Row:
    location_id: uuid.UUID
    created: datetime
    rating: int
    replied_at: datetime | None
    reply_source: str | None
    status: str
    topics: list[str]
    phrases: dict
    language: str | None

    @property
    def sentiment(self) -> str:
        return sentiment_label(self.rating)

    @property
    def response_hours(self) -> float | None:
        if self.replied_at is None:
            return None
        return max((self.replied_at - self.created).total_seconds() / 3600, 0.0)


def load_rows(db: Session, location_ids: list[uuid.UUID], since: datetime | None) -> list[Row]:
    stmt = select(
        Review.location_id,
        Review.review_created_at,
        Review.star_rating,
        Review.replied_at,
        Review.reply_source,
        Review.status,
        Review.topics,
        Review.phrases,
        Review.language,
    ).where(Review.location_id.in_(location_ids))
    if since is not None:
        stmt = stmt.where(Review.review_created_at >= since)
    return [
        Row(
            r[0],
            r[1],
            r[2],
            r[3],
            r[4].value if r[4] else None,
            r[5].value,
            r[6] or [],
            r[7] or {},
            r[8],
        )
        for r in db.execute(stmt.order_by(Review.review_created_at))
    ]


def lifetime(db: Session, location_ids: list[uuid.UUID]) -> dict:
    count, avg = db.execute(
        select(func.count(Review.id), func.avg(Review.star_rating)).where(
            Review.location_id.in_(location_ids)
        )
    ).one()
    return {"count": count, "avg_rating": float(avg) if avg is not None else None}


def queue_counts(db: Session, location_ids: list[uuid.UUID]) -> dict:
    rows = dict(
        db.execute(
            select(Review.status, func.count())
            .where(Review.location_id.in_(location_ids))
            .group_by(Review.status)
        ).all()
    )
    drafted = rows.get(ReviewStatus.drafted, 0)
    manual = rows.get(ReviewStatus.needs_manual, 0) + rows.get(ReviewStatus.publish_failed, 0)
    processing = rows.get(ReviewStatus.new, 0) + rows.get(ReviewStatus.processing, 0)
    return {
        "drafted": drafted,
        "manual": manual,
        "processing": processing,
        "needs_reply": drafted + manual + processing,
        "published": rows.get(ReviewStatus.published, 0) + rows.get(ReviewStatus.approved, 0),
        "skipped": rows.get(ReviewStatus.ignored, 0),
        "unanswered": rows.get(ReviewStatus.unanswered, 0),
        "all": sum(rows.values()),
    }


def between(rows: list[Row], start: datetime, end: datetime) -> list[Row]:
    return [r for r in rows if start <= r.created < end]


def _median(values: list[float]) -> float | None:
    return statistics.median(values) if values else None


def summarize(rows: list[Row]) -> dict:
    sentiment = Counter(r.sentiment for r in rows)
    hours = [h for r in rows if (h := r.response_hours) is not None]
    sources = Counter(r.reply_source for r in rows if r.reply_source)
    count = len(rows)
    return {
        "count": count,
        "avg_rating": sum(r.rating for r in rows) / count if count else None,
        "replied": len(hours),
        "response_rate": len(hours) / count * 100 if count else 0.0,
        "avg_response_hours": sum(hours) / len(hours) if hours else None,
        "median_response_hours": _median(hours),
        "within_24h": sum(h <= 24 for h in hours) / len(hours) * 100 if hours else 0.0,
        "sentiment": {k: sentiment.get(k, 0) for k in ("positive", "neutral", "negative")},
        "sources": {k: sources.get(k, 0) for k in ("ai", "ai_edited", "manual")},
    }


def compare(rows: list[Row], days: int, now: datetime) -> dict:
    span = timedelta(days=days)
    return {
        "current": summarize(between(rows, now - span, now + timedelta(seconds=1))),
        "previous": summarize(between(rows, now - 2 * span, now - span)),
    }


def _bounds(days: int, now: datetime, tz: ZoneInfo) -> tuple[str, list[tuple[datetime, datetime]]]:
    local = now.astimezone(tz)
    today = local.replace(hour=0, minute=0, second=0, microsecond=0)
    if days <= 30:
        starts = [today - i * DAY for i in range(days - 1, -1, -1)]
        return "day", [(s, s + DAY) for s in starts]
    if days <= 90:
        end = today + DAY
        return "week", [(end - (i + 1) * 7 * DAY, end - i * 7 * DAY) for i in range(12, -1, -1)]
    out = []
    for i in range(11, -1, -1):
        y, m = divmod(local.year * 12 + local.month - 1 - i, 12)
        start = local.replace(year=y, month=m + 1, day=1, hour=0, minute=0, second=0, microsecond=0)
        ny, nm = divmod(y * 12 + m + 1, 12)
        out.append((start, start.replace(year=ny, month=nm + 1)))
    return "month", out


def buckets(rows: list[Row], days: int, now: datetime, tz: ZoneInfo) -> dict:
    unit, bounds = _bounds(days, now, tz)
    return {
        "unit": unit,
        "items": [
            {"start": start, "end": end, **summarize(between(rows, start, end))}
            for start, end in bounds
        ],
    }


def rating_distribution(rows: list[Row]) -> list[dict]:
    counts = Counter(r.rating for r in rows)
    return [{"stars": s, "count": counts.get(s, 0)} for s in (5, 4, 3, 2, 1)]


def phrase_counts(rows: list[Row], kind: str, limit: int = 10) -> list[dict]:
    counts = Counter(p for r in rows for p in r.phrases.get(kind, []))
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    return [{"phrase": p, "count": n} for p, n in ranked[:limit]]


def topic_stats(rows: list[Row], days: int, now: datetime, tz: ZoneInfo) -> list[dict]:
    span = timedelta(days=days)
    current = between(rows, now - span, now + timedelta(seconds=1))
    previous = between(rows, now - 2 * span, now - span)
    _, weeks = _bounds(90, now, tz)

    def share(items: list[Row]) -> float:
        return sum(r.sentiment == "positive" for r in items) / len(items) * 100 if items else 0.0

    out = []
    for topic in TOPICS:
        hits = [r for r in current if topic in r.topics]
        if not hits:
            continue
        prev = [r for r in previous if topic in r.topics]
        sentiment = Counter(r.sentiment for r in hits)
        out.append(
            {
                "topic": topic,
                "mentions": len(hits),
                "positive": sentiment.get("positive", 0),
                "neutral": sentiment.get("neutral", 0),
                "negative": sentiment.get("negative", 0),
                "positive_share": share(hits),
                # A change in share only means something with a few mentions in both periods.
                "trend": share(hits) - share(prev)
                if len(hits) >= MIN_TREND and len(prev) >= MIN_TREND
                else None,
                "weekly": [sum(topic in r.topics for r in between(rows, s, e)) for s, e in weeks],
            }
        )
    return sorted(out, key=lambda t: -t["mentions"])


LANGUAGE_NAMES = {
    "en": "English",
    "de": "German",
    "ja": "Japanese",
    "ko": "Korean",
    "zh": "Chinese",
    "es": "Spanish",
    "fr": "French",
    "it": "Italian",
    "pt": "Portuguese",
}


def languages(rows: list[Row], limit: int = 5) -> list[dict]:
    groups: dict[str, list[Row]] = {}
    for r in rows:
        groups.setdefault(r.language or "en", []).append(r)
    ranked = sorted(groups.items(), key=lambda kv: -len(kv[1]))[:limit]
    return [
        {
            "code": code,
            "label": LANGUAGE_NAMES.get(code, code.upper()),
            "count": len(items),
            "share": len(items) / len(rows) * 100 if rows else 0.0,
            "avg_rating": sum(r.rating for r in items) / len(items),
        }
        for code, items in ranked
    ]
