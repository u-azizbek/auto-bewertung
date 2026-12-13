"""Stage 5 — output guardrails.

Deterministic checks on the generated reply before it reaches the dashboard. A failing
"blocking" check keeps the draft but forces manual review; "soft" flags lower confidence.
"""

import re
from dataclasses import dataclass, field

_COMMITMENTS = re.compile(
    r"\b(refund|rückerstattung|erstatten|gutschein|voucher|discount|rabatt|kostenlos|"
    r"free of charge|compensation|entschädigung|gratis)\b",
    re.IGNORECASE,
)
_CONTACT = re.compile(r"(https?://|www\.|[\w.+-]+@[\w-]+\.\w+|\+?\d[\d\s/-]{7,}\d)")
_LEAKED_TAGS = re.compile(r"</?(review|business_context|system)>", re.IGNORECASE)
_PLACEHOLDER = re.compile(r"\[[A-Z_]+_\d+\]")

MAX_CHARS = 4096  # Google's limit for review replies


@dataclass
class GuardrailResult:
    blocking: list[str] = field(default_factory=list)
    soft: list[str] = field(default_factory=list)

    @property
    def passed(self) -> bool:
        return not self.blocking

    @property
    def flags(self) -> list[str]:
        return self.blocking + self.soft


def check_reply(
    reply: str, allowed_placeholders: set[str], business_context: dict
) -> GuardrailResult:
    result = GuardrailResult()
    allowed_text = " ".join(str(v) for v in business_context.values())

    if not reply.strip():
        result.blocking.append("empty")
    if len(reply) > MAX_CHARS:
        result.blocking.append("too_long")
    if _COMMITMENTS.search(reply):
        result.blocking.append("monetary_commitment")
    if _LEAKED_TAGS.search(reply):
        result.blocking.append("prompt_leak")
    for match in _CONTACT.findall(reply):
        if match not in allowed_text:
            result.blocking.append("unapproved_contact_info")
            break
    unknown = set(_PLACEHOLDER.findall(reply)) - allowed_placeholders
    if unknown:
        result.blocking.append("unknown_placeholder")

    if len(reply.split()) < 8:
        result.soft.append("very_short")
    return result
