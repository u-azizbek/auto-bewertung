from fastapi import APIRouter
from sqlalchemy import select

from app.api.deps import CAN_ADMIN, CurrentAccess, DbSession
from app.models import Location
from app.schemas.review import LocationIn, LocationOut

router = APIRouter(prefix="/locations", tags=["locations"])


@router.get("", response_model=list[LocationOut])
def list_locations(db: DbSession, access: CurrentAccess):
    stmt = select(Location).where(Location.organization_id.in_(access.org_ids))
    return db.scalars(stmt.order_by(Location.name)).all()


@router.post("", response_model=LocationOut, status_code=201)
def create_location(body: LocationIn, db: DbSession, access: CurrentAccess):
    access.require(body.organization_id, CAN_ADMIN)
    location = Location(**body.model_dump())
    db.add(location)
    db.commit()
    return location
