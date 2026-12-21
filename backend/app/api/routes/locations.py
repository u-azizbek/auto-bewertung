import uuid
from datetime import timedelta

from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.api.deps import CAN_ADMIN, CurrentAccess, DbSession
from app.api.scope import CurrentScope
from app.models import Location
from app.schemas.review import LocationIn, LocationOut, LocationPatch, LocationStatsOut
from app.services import analytics as a

router = APIRouter(prefix="/locations", tags=["locations"])


@router.get("", response_model=list[LocationOut])
def list_locations(db: DbSession, access: CurrentAccess):
    stmt = select(Location).where(Location.organization_id.in_(access.org_ids))
    return db.scalars(stmt.order_by(Location.name)).all()


@router.get("/stats", response_model=list[LocationStatsOut])
def location_stats(db: DbSession, scope: CurrentScope):
    """Every location of the organization with its headline numbers."""
    rows = a.load_rows(db, [loc.id for loc in scope.all_locations], scope.now - timedelta(days=90))
    connected = bool(scope.org.google_refresh_token_enc) or scope.org.is_simulation
    out = []
    for loc in scope.all_locations:
        mine = [r for r in rows if r.location_id == loc.id]
        life = a.lifetime(db, [loc.id])
        last90 = a.summarize(mine)
        last30 = a.summarize([r for r in mine if r.created >= scope.now - timedelta(days=30)])
        out.append(
            LocationStatsOut(
                **LocationOut.model_validate(loc).model_dump(),
                connected=connected
                and (loc.google_location_name is not None or scope.org.is_simulation),
                review_count=life["count"],
                avg_rating=life["avg_rating"],
                avg_rating_90d=last90["avg_rating"],
                waiting=a.queue_counts(db, [loc.id])["needs_reply"],
                response_rate_30d=last30["response_rate"],
            )
        )
    return out


@router.post("", response_model=LocationOut, status_code=201)
def create_location(body: LocationIn, db: DbSession, access: CurrentAccess):
    access.require(body.organization_id, CAN_ADMIN)
    data = body.model_dump()
    for key in ("name", "city", "address"):
        if isinstance(data[key], str):
            data[key] = data[key].strip() or None
    if not data["name"]:
        raise HTTPException(422, "Name is required")
    location = Location(**data)
    db.add(location)
    db.commit()
    return location


@router.patch("/{location_id}", response_model=LocationOut)
def update_location(
    location_id: uuid.UUID, body: LocationPatch, db: DbSession, access: CurrentAccess
):
    location = db.get(Location, location_id)
    if location is None:
        raise HTTPException(404, "Not found")
    access.require(location.organization_id, CAN_ADMIN)
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(location, field, value.strip() if isinstance(value, str) else value)
    db.commit()
    return location
