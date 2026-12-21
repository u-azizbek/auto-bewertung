from fastapi import APIRouter, Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.deps import get_current_user
from app.api.routes import alerts, auth, dashboard, health, locations, organizations, reviews
from app.core.config import get_settings
from app.core.logging import configure_logging

settings = get_settings()
configure_logging(settings.log_level, json=settings.env != "dev")

app = FastAPI(title="auto-bewertung API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api = APIRouter(prefix="/api/v1")
api.include_router(auth.router)
# Everything except auth and health needs a signed-in user.
signed_in = [Depends(get_current_user)]
api.include_router(locations.router, dependencies=signed_in)
api.include_router(reviews.router, dependencies=signed_in)
api.include_router(dashboard.router, dependencies=signed_in)
api.include_router(alerts.router, dependencies=signed_in)
api.include_router(organizations.router, dependencies=signed_in)

app.include_router(health.router)
app.include_router(api)
