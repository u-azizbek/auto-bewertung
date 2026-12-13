from fastapi import APIRouter
from redis import Redis
from sqlalchemy import text

from app.api.deps import DbSession
from app.core.config import get_settings

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> dict:
    return {"status": "ok"}


@router.get("/ready")
def ready(db: DbSession) -> dict:
    db.execute(text("SELECT 1"))
    Redis.from_url(get_settings().redis_url).ping()
    return {"status": "ready"}
