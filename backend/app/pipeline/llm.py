"""Stage 4 — LLM generation.

One call returns the draft *and* the analytics (sentiment, topics, confidence) as
structured output, so sentiment tracking costs no extra request.
"""

import time
from dataclasses import dataclass
from typing import Literal

import anthropic
from pydantic import BaseModel, Field

from app.core.config import get_settings


class DraftOutput(BaseModel):
    reply: str = Field(description="The public reply text, using placeholders as given.")
    language: str = Field(description="ISO 639-1 code of the review language, e.g. 'de'.")
    sentiment: float = Field(description="Review sentiment from -1 (negative) to 1 (positive).")
    topics: list[str] = Field(
        description="1-4 short lowercase English topic tags, e.g. 'service', 'wait time'."
    )
    confidence: Literal["high", "medium", "low"] = Field(
        description="How safe this reply is to publish without edits."
    )


@dataclass
class GenerationResult:
    output: DraftOutput | None
    refused: bool
    model: str
    input_tokens: int
    output_tokens: int
    latency_ms: int


_client: anthropic.Anthropic | None = None


def get_client() -> anthropic.Anthropic:
    global _client
    if _client is None:
        key = get_settings().anthropic_api_key
        _client = anthropic.Anthropic(api_key=key) if key else anthropic.Anthropic()
    return _client


def generate_draft(system_prompt: str, review_text: str, star_rating: int) -> GenerationResult:
    settings = get_settings()
    user_msg = (
        f"Star rating: {star_rating}/5\n<review>\n{review_text}\n</review>\n\n"
        "Write the reply and fill in the analysis fields."
    )
    started = time.monotonic()
    response = get_client().messages.parse(
        model=settings.llm_model,
        max_tokens=settings.llm_max_tokens,
        output_config={"effort": settings.llm_effort},
        # The system prompt is identical across reviews of a location -> cache it.
        system=[{"type": "text", "text": system_prompt, "cache_control": {"type": "ephemeral"}}],
        messages=[{"role": "user", "content": user_msg}],
        output_format=DraftOutput,
    )
    latency_ms = int((time.monotonic() - started) * 1000)
    refused = response.stop_reason == "refusal"
    return GenerationResult(
        output=None if refused else response.parsed_output,
        refused=refused,
        model=response.model,
        input_tokens=response.usage.input_tokens,
        output_tokens=response.usage.output_tokens,
        latency_ms=latency_ms,
    )
