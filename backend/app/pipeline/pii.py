"""Stage 2 — PII sanitization with reversible placeholders.

PII is replaced by typed placeholders ([EMAIL_1], [PHONE_1], [PERSON_1]...) before the
text leaves our infrastructure, and restored afterwards so the reply can still greet the
reviewer by name. The reviewer display name is known up front, so it is always masked.

Regex covers structured PII. For free-text names/addresses, plug an NER model
(e.g. Presidio + spaCy de_core_news) into `_ner_entities` later.
"""

import re
from dataclasses import dataclass, field

_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("EMAIL", re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")),
    ("IBAN", re.compile(r"\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b")),
    ("PHONE", re.compile(r"(?<!\w)(?:\+|00)?\d[\d\s/().-]{6,}\d(?!\w)")),
    (
        "ORDER_ID",
        re.compile(r"\b(?:order|bestellung|rechnung)\s*(?:nr\.?|#)?\s*[A-Z0-9-]{5,}\b", re.I),
    ),
]


@dataclass
class SanitizedText:
    text: str
    mapping: dict[str, str] = field(default_factory=dict)  # placeholder -> original

    def restore(self, text: str) -> str:
        for placeholder, original in self.mapping.items():
            text = text.replace(placeholder, original)
        return text


def _ner_entities(text: str) -> list[tuple[str, str]]:
    """Hook for an NER model. Returns (label, surface_text) pairs."""
    return []


def sanitize(text: str, reviewer_name: str | None = None) -> SanitizedText:
    mapping: dict[str, str] = {}
    counters: dict[str, int] = {}

    def placeholder(label: str, original: str) -> str:
        for ph, orig in mapping.items():
            if orig == original:
                return ph
        counters[label] = counters.get(label, 0) + 1
        ph = f"[{label}_{counters[label]}]"
        mapping[ph] = original
        return ph

    out = text
    if reviewer_name:
        # The reviewer's first name is what a reply would use.
        first = reviewer_name.split()[0]
        ph = placeholder("REVIEWER", first)
        out = re.sub(re.escape(reviewer_name), ph, out, flags=re.I)
        out = re.sub(rf"\b{re.escape(first)}\b", ph, out, flags=re.I)

    for label, pattern in _PATTERNS:
        out = pattern.sub(lambda m, label=label: placeholder(label, m.group(0)), out)

    for label, surface in _ner_entities(out):
        out = out.replace(surface, placeholder(label, surface))

    return SanitizedText(out, mapping)
