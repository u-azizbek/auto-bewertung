"""Which organization and locations a dashboard request is about."""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import Depends, HTTPException, Query
from sqlalchemy import select

from app.api.deps import CurrentAccess, DbSession
from app.models import Location, Organization, Role


@dataclass
class Scope:
    org: Organization
    role: Role
    locations: list[Location]  # the selected one, or all of the organization's
    all_locations: list[Location]
    tz: ZoneInfo
    now: datetime

    @property
    def location_ids(self) -> list[uuid.UUID]:
        return [loc.id for loc in self.locations]


def get_scope(
    db: DbSession,
    access: CurrentAccess,
    organization_id: Annotated[uuid.UUID, Query()],
    location_id: Annotated[uuid.UUID | None, Query()] = None,
    tz: Annotated[str, Query(max_length=64)] = "Europe/Berlin",
) -> Scope:
    role = access.require(organization_id)
    org = db.get(Organization, organization_id)
    if org is None:
        raise HTTPException(404, "Not found")
    all_locations = list(
        db.scalars(
            select(Location).where(Location.organization_id == org.id).order_by(Location.name)
        )
    )
    if location_id is not None:
        selected = [loc for loc in all_locations if loc.id == location_id]
        if not selected:
            raise HTTPException(404, "Not found")
    else:
        selected = all_locations
    try:
        zone = ZoneInfo(tz)
    except (ZoneInfoNotFoundError, ValueError):
        zone = ZoneInfo("Europe/Berlin")
    return Scope(org, role, selected, all_locations, zone, datetime.now(UTC))


CurrentScope = Annotated[Scope, Depends(get_scope)]
