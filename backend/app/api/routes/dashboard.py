"""Numbers for the dashboard pages. Every endpoint takes organization_id (+ location_id, tz)."""

import csv
import io
from datetime import timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select

from app.api.deps import DbSession
from app.api.scope import CurrentScope
from app.models import Review
from app.services import analytics as a

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

RangeKey = Literal["7d", "30d", "90d", "12m"]
WINDOW_DAYS = 400  # enough for 12 calendar months and a previous 90-day period


def _rows(db, scope, days: int = WINDOW_DAYS):
    return a.load_rows(db, scope.location_ids, scope.now - timedelta(days=days))


@router.get("/overview")
def overview(db: DbSession, scope: CurrentScope, range: RangeKey = "30d"):
    days = a.RANGES[range]
    rows = _rows(db, scope, max(WINDOW_DAYS, 2 * days + 1))
    in_range = a.between(rows, scope.now - timedelta(days=days), scope.now + timedelta(seconds=1))

    per_location = []
    for loc in scope.all_locations:
        loc_rows = [r for r in rows if r.location_id == loc.id]
        per_location.append(
            {
                "id": loc.id,
                "name": loc.name,
                "city": loc.city,
                "rating": a.lifetime(db, [loc.id])["avg_rating"],
                "waiting": a.queue_counts(db, [loc.id])["needs_reply"],
                "response_rate": a.summarize(
                    a.between(
                        loc_rows, scope.now - timedelta(days=days), scope.now + timedelta(seconds=1)
                    )
                )["response_rate"],
            }
        )
    return {
        "now": scope.now,
        "range_days": days,
        "lifetime": a.lifetime(db, scope.location_ids),
        **a.compare(rows, days, scope.now),
        "series": a.buckets(rows, days, scope.now, scope.tz),
        "rating_distribution": a.rating_distribution(in_range),
        "phrases": {
            "praise": a.phrase_counts(in_range, "praise", 8),
            "complaints": a.phrase_counts(in_range, "complaints", 8),
        },
        "queue": a.queue_counts(db, scope.location_ids),
        "locations": per_location,
    }


@router.get("/analytics")
def analytics(db: DbSession, scope: CurrentScope):
    rows = _rows(db, scope)
    month_series = a.buckets(rows, 365, scope.now, scope.tz)
    thirty = timedelta(days=30)
    current = a.between(rows, scope.now - thirty, scope.now + timedelta(seconds=1))
    previous = a.between(rows, scope.now - 2 * thirty, scope.now - thirty)
    by_location = []
    for loc in scope.all_locations:
        loc_rows = [r for r in rows if r.location_id == loc.id]
        by_location.append(
            {
                "id": loc.id,
                "name": loc.name,
                "city": loc.city,
                "monthly_rating": [
                    m["avg_rating"] for m in a.buckets(loc_rows, 365, scope.now, scope.tz)["items"]
                ],
                "last_30_days": a.summarize(
                    a.between(loc_rows, scope.now - thirty, scope.now + timedelta(seconds=1))
                ),
            }
        )
    return {
        "now": scope.now,
        "current": a.summarize(current),
        "previous": a.summarize(previous),
        "months": month_series,
        "locations": by_location,
    }


@router.get("/insights")
def insights(db: DbSession, scope: CurrentScope, range: RangeKey = "90d"):
    days = a.RANGES[range]
    rows = _rows(db, scope, max(WINDOW_DAYS, 2 * days + 1))
    in_range = a.between(rows, scope.now - timedelta(days=days), scope.now + timedelta(seconds=1))
    return {
        "now": scope.now,
        "range_days": days,
        "summary": a.summarize(in_range),
        "praise": a.phrase_counts(in_range, "praise", 10),
        "complaints": a.phrase_counts(in_range, "complaints", 10),
        "topics": a.topic_stats(rows, days, scope.now, scope.tz),
        "months": a.buckets(rows, 365, scope.now, scope.tz),
        "languages": a.languages(in_range),
    }


@router.get("/reports")
def reports(db: DbSession, scope: CurrentScope, months: Annotated[int, Query(ge=1, le=12)] = 6):
    rows = _rows(db, scope)
    items = a.buckets(rows, 365, scope.now, scope.tz)["items"][-months:]
    out = []
    for m in reversed(items):
        month_rows = a.between(rows, m["start"], m["end"])
        praise = a.phrase_counts(month_rows, "praise", 1)
        complaints = a.phrase_counts(month_rows, "complaints", 1)
        out.append(
            {
                **m,
                "in_progress": m["end"] > scope.now,
                "top_praise": praise[0]["phrase"] if praise else None,
                "top_complaint": complaints[0]["phrase"] if complaints else None,
            }
        )
    return {"now": scope.now, "items": out}


@router.get("/reports/{year}/{month}.csv")
def report_csv(year: int, month: int, db: DbSession, scope: CurrentScope):
    if not 1 <= month <= 12 or not 2000 <= year <= 2100:
        raise HTTPException(404, "Not found")
    start = scope.now.astimezone(scope.tz).replace(
        year=year, month=month, day=1, hour=0, minute=0, second=0, microsecond=0
    )
    ny, nm = divmod(year * 12 + month, 12)
    end = start.replace(year=ny, month=nm + 1)
    names = {loc.id: loc.name for loc in scope.all_locations}
    reviews = db.scalars(
        select(Review)
        .where(
            Review.location_id.in_(scope.location_ids),
            Review.review_created_at >= start,
            Review.review_created_at < end,
        )
        .order_by(Review.review_created_at)
    )
    return csv_response(
        f"report-{year}-{month:02d}.csv",
        [review_csv_row(r, names, scope.tz) for r in reviews],
    )


CSV_HEAD = [
    "Date",
    "Location",
    "Author",
    "Stars",
    "Language",
    "Review",
    "Status",
    "Reply",
    "Replied at",
]


def review_csv_row(r: Review, names: dict, tz) -> list:
    return [
        r.review_created_at.astimezone(tz).strftime("%Y-%m-%d %H:%M"),
        names.get(r.location_id, ""),
        r.reviewer_display_name or "",
        r.star_rating,
        r.language or "",
        r.comment or "",
        r.status.value,
        r.existing_reply or "",
        r.replied_at.astimezone(tz).strftime("%Y-%m-%d %H:%M") if r.replied_at else "",
    ]


def csv_response(filename: str, rows) -> StreamingResponse:
    def generate():
        buf = io.StringIO()
        writer = csv.writer(buf)
        buf.write("\ufeff")  # Excel opens UTF-8 correctly with a BOM
        writer.writerow(CSV_HEAD)
        for row in rows:
            # Cells starting with = + - @ are formulas in spreadsheets: neutralise them.
            writer.writerow(["'" + c if isinstance(c, str) and c[:1] in "=+-@" else c for c in row])
            if buf.tell() > 64_000:
                yield buf.getvalue()
                buf.seek(0)
                buf.truncate()
        yield buf.getvalue()

    return StreamingResponse(
        generate(),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
