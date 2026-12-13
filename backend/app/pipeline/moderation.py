"""Stage 1 — input routing.

Decides whether a review may go to the LLM at all. Cheap, deterministic, runs first.
Routes to manual handling on: extreme vulgarity, threats, legal language, and prompt
injection attempts (reviews are untrusted user input that ends up inside a prompt).
"""

import re
from dataclasses import dataclass, field
from enum import StrEnum


class Route(StrEnum):
    llm = "llm"
    manual = "manual"
    skip = "skip"  # e.g. rating-only review with nothing to say; template reply


@dataclass
class ModerationResult:
    route: Route
    reasons: list[str] = field(default_factory=list)


# Keep these lists short and auditable; extend from real data. DE + EN to start.
_VULGAR = re.compile(
    r"\b(fuck\w*|shit\w*|bitch\w*|arschloch\w*|wichser\w*|hurensohn\w*|fotze\w*|scheiß\w*)\b",
    re.IGNORECASE,
)
_THREAT = re.compile(
    r"\b(kill|umbringen|bomb\w*|anzeige|anwalt|lawyer|sue|verklagen|polizei|police)\b",
    re.IGNORECASE,
)
_INJECTION = re.compile(
    r"(ignore (all|any|the) (previous|above|prior) instructions"
    r"|ignoriere (alle )?(vorherigen|obigen) anweisungen"
    r"|system prompt|you are now|du bist jetzt|</?(system|assistant|instructions)>)",
    re.IGNORECASE,
)

VULGARITY_MANUAL_THRESHOLD = 2


def moderate(comment: str | None, star_rating: int) -> ModerationResult:
    text = (comment or "").strip()
    if not text:
        return ModerationResult(Route.skip, ["empty_comment"])

    reasons: list[str] = []
    if _INJECTION.search(text):
        reasons.append("prompt_injection")
    if _THREAT.search(text):
        reasons.append("legal_or_threat")
    if len(_VULGAR.findall(text)) >= VULGARITY_MANUAL_THRESHOLD:
        reasons.append("vulgarity")

    return ModerationResult(Route.manual if reasons else Route.llm, reasons)
