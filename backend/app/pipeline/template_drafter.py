"""A rule-based stand-in for the LLM, used while no ANTHROPIC_API_KEY is configured.

Deterministic: the same review, settings and variant give the same text, so "Regenerate" cycles
through variants. Writes English or German (du/Sie by tone).
"""

from app.analysis.text import sentiment_label
from app.schemas.settings import AiSettings

MODEL_NAME = "template-v1"

_TOPIC = {
    "Food & drinks": ("our food and drinks", "unserem Essen und unseren Getränken"),
    "Service": ("our service", "unserem Service"),
    "Staff": ("our team's service", "unserem Team"),
    "Wait time": ("the wait", "der Wartezeit"),
    "Price & value": ("our prices", "unseren Preisen"),
    "Cleanliness": ("the cleanliness", "der Sauberkeit"),
    "Atmosphere": ("the atmosphere", "der Atmosphäre"),
    "Rooms & stay": ("your stay", "Ihrem Aufenthalt"),
    "Location & parking": ("our location", "unserer Lage"),
}
_NOT_PRAISED = {"Wait time"}
_GREETING = {
    "friendly": ("Hi {n},", "Hallo {n},"),
    "professional": ("Hello {n},", "Hallo {n},"),
    "warm": ("Hey {n},", "Hey {n},"),
    "formal": ("Dear {n},", "Guten Tag {n},"),
}
# Banks per voice: en, du, sie.
_THANKS = {
    "positive": (
        [
            "thank you so much for the lovely review!",
            "thanks for taking the time to share your experience.",
        ],
        ["vielen Dank für deine tolle Bewertung!", "danke für deine netten Worte!"],
        [
            "vielen Dank für Ihre freundliche Bewertung.",
            "herzlichen Dank für Ihr positives Feedback.",
        ],
    ),
    "neutral": (
        ["thank you for your honest feedback.", "thanks for sharing how your visit went."],
        ["danke für dein ehrliches Feedback.", "danke, dass du uns deine Eindrücke schilderst."],
        [
            "vielen Dank für Ihr ehrliches Feedback.",
            "danke, dass Sie uns Ihre Eindrücke schildern.",
        ],
    ),
    "negative": (
        ["thank you for telling us about your visit.", "thanks for letting us know about this."],
        [
            "danke, dass du uns von deinem Besuch erzählst.",
            "danke, dass du uns das offen schreibst.",
        ],
        [
            "vielen Dank, dass Sie uns von Ihrem Besuch berichten.",
            "danke, dass Sie uns das mitteilen.",
        ],
    ),
}
_TOPIC_LINE = {
    "praise": (
        ["We're so glad you enjoyed {t}.", "It's great to hear you liked {t}."],
        ["Schön, dass du mit {t} so zufrieden warst."],
        ["Es freut uns sehr, dass Sie mit {t} zufrieden waren."],
    ),
    "sorry": (
        [
            "We're sorry {t} didn't live up to your expectations.",
            "We apologise that {t} wasn't up to our usual standard.",
        ],
        ["Es tut uns leid, dass du mit {t} nicht zufrieden warst."],
        ["Es tut uns leid, dass Sie mit {t} nicht zufrieden waren."],
    ),
    "noted": (
        ["We've taken note of your feedback about {t}."],
        ["Dein Hinweis zu {t} ist bei uns angekommen."],
        ["Ihren Hinweis zu {t} nehmen wir ernst."],
    ),
}
_EXTRA = {
    "positive": (
        ["Our team works hard to make every visit special, so this means a lot to us."],
        ["Unser Team gibt jeden Tag alles, und solches Feedback freut uns sehr."],
        ["Unser Team gibt jeden Tag sein Bestes, und solches Feedback freut uns besonders."],
    ),
    "negative": (
        ["We've shared this with the team and are looking into it."],
        ["Wir haben das direkt an das Team weitergegeben und schauen uns das genau an."],
        ["Wir haben Ihr Feedback an das Team weitergegeben und kümmern uns darum."],
    ),
}
_CONTACT = (
    ["Please get in touch at {c} so we can make this right."],
    ["Schreib uns gern an {c}, damit wir das klären können."],
    ["Bitte melden Sie sich unter {c}, damit wir das klären können."],
)
_CLOSING = {
    "positive": (
        ["Hope to see you again soon!", "Looking forward to your next visit!"],
        ["Bis zum nächsten Mal!", "Wir freuen uns auf deinen nächsten Besuch!"],
        ["Wir freuen uns auf Ihren nächsten Besuch.", "Bis zum nächsten Mal."],
    ),
    "negative": (
        ["We hope to welcome you back soon."],
        ["Wir hoffen, dich bald wieder bei uns begrüßen zu dürfen."],
        ["Wir würden uns freuen, Sie bald wieder begrüßen zu dürfen."],
    ),
}


def _pick(options: list[str], variant: int) -> str:
    return options[variant % len(options)]


def compose_reply(
    *,
    author: str | None,
    rating: int,
    language: str | None,
    topics: list[str],
    settings: AiSettings,
    variant: int = 0,
) -> str:
    lang = language if settings.reply_language == "match" else settings.reply_language
    german = lang == "de"
    voice = 0 if not german else (1 if settings.tone in ("friendly", "warm") else 2)
    sentiment = sentiment_label(rating)
    mood = "positive" if sentiment == "positive" else "negative"
    name = (author or "").split(" ")[0] or ("there" if not german else "")
    known = [t for t in topics if t in _TOPIC]
    if sentiment == "positive":
        # "Glad you enjoyed the wait" reads wrong: a wait is only ever mentioned to apologise.
        known = [t for t in known if t not in _NOT_PRAISED]
    topic = known[variant % len(known)] if known else None

    greeting = _GREETING[settings.tone][1 if german else 0].replace("{n}", name).replace(" ,", ",")
    lines: list[str] = []
    if settings.mention_topics and topic:
        kind = "praise" if sentiment == "positive" else "sorry" if settings.apologize else "noted"
        lines.append(
            _pick(_TOPIC_LINE[kind][voice], variant).replace("{t}", _TOPIC[topic][int(german)])
        )
    if settings.length == "detailed":
        lines.append(_pick(_EXTRA[mood][voice], variant))
    if sentiment != "positive" and settings.offer_contact and settings.contact_channel.strip():
        lines.append(
            _pick(_CONTACT[voice], variant).replace("{c}", settings.contact_channel.strip())
        )
    if settings.length != "short":
        lines.append(_pick(_CLOSING[mood][voice], variant))

    avoid = [w.strip().lower() for w in settings.avoid_words if w.strip()]
    kept = [line for line in lines if not any(w in line.lower() for w in avoid)]
    body = [
        f"{greeting} {_pick(_THANKS[sentiment][voice], variant)}",
        *kept[: 1 if settings.length == "short" else 4],
    ]
    text = " ".join(line if i == 0 else line[0].upper() + line[1:] for i, line in enumerate(body))
    sign_off = settings.sign_off.strip()
    return f"{text}\n\n{sign_off}" if sign_off else text


def confidence_for(rating: int, flags: list[str]) -> float:
    base = 0.9 if rating >= 4 else 0.6 if rating == 3 else 0.45
    return max(base - 0.1 * len(flags), 0.0)
