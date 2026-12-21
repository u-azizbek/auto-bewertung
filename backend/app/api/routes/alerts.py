import uuid
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select, update

from app.api.deps import CurrentAccess, DbSession
from app.models import Alert, AlertKind

router = APIRouter(prefix="/alerts", tags=["alerts"])


class AlertOut(BaseModel):
    id: uuid.UUID
    kind: AlertKind
    rule: str
    title: str
    body: str
    href: str | None
    location_id: uuid.UUID | None
    review_id: uuid.UUID | None
    created_at: datetime
    read: bool


class ReadIn(BaseModel):
    read: bool = True


def _out(a: Alert) -> AlertOut:
    return AlertOut(
        id=a.id,
        kind=a.kind,
        rule=a.rule,
        title=a.title,
        body=a.body,
        href=a.href,
        location_id=a.location_id,
        review_id=a.review_id,
        created_at=a.created_at,
        read=a.read_at is not None,
    )


@router.get("", response_model=list[AlertOut])
def list_alerts(
    db: DbSession,
    access: CurrentAccess,
    organization_id: uuid.UUID,
    limit: Annotated[int, Query(ge=1, le=200)] = 100,
):
    access.require(organization_id)
    alerts = db.scalars(
        select(Alert)
        .where(Alert.organization_id == organization_id)
        .order_by(Alert.created_at.desc())
        .limit(limit)
    )
    return [_out(a) for a in alerts]


@router.post("/{alert_id}/read", response_model=AlertOut)
def set_read(alert_id: uuid.UUID, body: ReadIn, db: DbSession, access: CurrentAccess):
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise HTTPException(404, "Not found")
    access.require(alert.organization_id)
    alert.read_at = datetime.now(UTC) if body.read else None
    db.commit()
    return _out(alert)


@router.post("/read-all", status_code=204)
def read_all(organization_id: uuid.UUID, db: DbSession, access: CurrentAccess):
    access.require(organization_id)
    db.execute(
        update(Alert)
        .where(Alert.organization_id == organization_id, Alert.read_at.is_(None))
        .values(read_at=datetime.now(UTC))
    )
    db.commit()
