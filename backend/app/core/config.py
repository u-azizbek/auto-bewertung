from functools import lru_cache
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: Literal["dev", "staging", "prod"] = "dev"
    log_level: str = "INFO"
    cors_origins: list[str] = ["http://localhost:3000"]

    # Infrastructure
    database_url: str = "postgresql+psycopg://bewertung:bewertung@postgres:5432/bewertung"
    redis_url: str = "redis://redis:6379/0"

    # Secrets
    secret_key: str = "change-me"
    # Fernet key used to encrypt Google OAuth refresh tokens at rest.
    token_encryption_key: str = ""

    # LLM
    anthropic_api_key: str = ""
    llm_model: str = "claude-opus-5-5"
    llm_effort: Literal["low", "medium", "high"] = "low"
    llm_max_tokens: int = 2000

    # Google Business Profile
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8001/api/v1/google/oauth/callback"
    google_pubsub_topic: str = ""
    review_poll_interval_seconds: int = Field(default=900, ge=60)

    # Pipeline policy
    auto_publish_enabled: bool = False  # rollout phase 1: every draft is human-approved
    auto_publish_min_rating: int = 5


@lru_cache
def get_settings() -> Settings:
    return Settings()
