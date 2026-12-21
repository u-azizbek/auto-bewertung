from typing import Literal

from pydantic import BaseModel, Field

Tone = Literal["friendly", "professional", "warm", "formal"]


class AiSettings(BaseModel):
    """How replies are written for an organization. Stored in organizations.ai_settings."""

    auto_positive: bool = False  # publish 4-5 star drafts without approval
    auto_negative: bool = False
    tone: Tone = "friendly"
    length: Literal["short", "standard", "detailed"] = "standard"
    reply_language: Literal["match", "en", "de"] = "match"
    mention_topics: bool = True
    sign_off: str = Field(default="", max_length=200)
    business_context: str = Field(default="", max_length=2000)
    avoid_words: list[str] = Field(default_factory=lambda: ["refund", "discount"], max_length=50)
    apologize: bool = True
    offer_contact: bool = True
    contact_channel: str = Field(default="", max_length=200)
    # Reviews at or below this rating always go to a person (0 = never).
    manual_below_stars: int = Field(default=1, ge=0, le=5)


class AlertRules(BaseModel):
    """Which events create alerts. Stored in organizations.alert_rules."""

    low_rating: bool = True  # 1-2 star review
    needs_person: bool = True  # routed to a person (legal, injection, guardrail)
    rating_drop: bool = True  # 30-day average down 0.2 stars or more
    drafts_waiting: bool = False  # a draft waited more than 24 hours
    sync_problems: bool = True  # Google connection lost


class NotificationPrefs(BaseModel):
    """Per-user email preferences. Stored in users.preferences["notifications"]."""

    weekly_summary: bool = True
    monthly_report: bool = True
    instant_negative: bool = False
    report_recipients: list[str] = Field(default_factory=list, max_length=20)
