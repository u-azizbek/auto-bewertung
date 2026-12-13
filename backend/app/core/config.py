from functools import lru_cache
from typing import Literal

from pydantic import Field, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    env: Literal["dev", "staging", "prod"] = "dev"
    log_level: str = "INFO"
    cors_origins: list[str] = ["http://localhost:3000"]
    # Public address of the website. The browser reaches the API through it (/api/*), so
    # Google sign-in returns there and the session cookie belongs to the website.
    app_url: str = "http://localhost:3000"

    # Infrastructure
    database_url: str = "postgresql+psycopg://bewertung:bewertung@postgres:5432/bewertung"
    redis_url: str = "redis://redis:6379/0"

    # Secrets
    # Signs session cookies. Use a long random value outside dev.
    secret_key: str = "change-me"
    session_ttl_seconds: int = Field(default=7 * 24 * 3600, ge=300)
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

    @property
    def google_login_enabled(self) -> bool:
        return bool(self.google_client_id and self.google_client_secret)

    @property
    def google_login_redirect_uri(self) -> str:
        return f"{self.app_url.rstrip('/')}/api/v1/auth/google/callback"

    @property
    def cookie_secure(self) -> bool:
        return self.env != "dev"

    @model_validator(mode="after")
    def _require_real_secret_outside_dev(self) -> "Settings":
        if self.env != "dev" and (self.secret_key == "change-me" or len(self.secret_key) < 32):
            raise ValueError("SECRET_KEY must be a random value of at least 32 characters")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
