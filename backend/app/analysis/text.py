"""Rule-based review analysis: language, topics and the phrases customers use.

Used for imported history and as a fallback when no LLM is configured. Fast and deterministic,
so a whole dataset can be analysed at import time. Keyword lists cover English and German.
"""

import re
from dataclasses import dataclass, field

# --- Language ------------------------------------------------------------------------------

_TRANSLATED = re.compile(
    r"^\(Translated by Google\)\s*(?P<translation>.*?)\s*\(Original\)\s*(?P<original>.*)$", re.S
)
_STOPWORDS = {
    "de": {"und", "der", "die", "das", "nicht", "sehr", "ist", "mit", "ein", "eine", "wir", "war"},
    "es": {"el", "la", "los", "las", "muy", "pero", "con", "para", "que", "es", "una", "bueno"},
    "fr": {"le", "la", "les", "est", "très", "avec", "pour", "une", "des", "pas", "nous", "bon"},
    "it": {"il", "la", "molto", "con", "per", "che", "una", "non", "sono", "buono", "della"},
    "pt": {"o", "a", "os", "muito", "com", "para", "que", "uma", "não", "bom", "foi"},
    "en": {"the", "and", "was", "very", "with", "for", "not", "they", "this", "great", "good"},
}
_WORD = re.compile(r"[a-zà-ÿäöüß']+")


@dataclass
class Text:
    original: str | None
    translation: str | None
    language: str


def detect_language(text: str) -> str:
    if re.search(r"[\u3040-\u30ff]", text):
        return "ja"
    if re.search(r"[\uac00-\ud7af]", text):
        return "ko"
    if re.search(r"[\u4e00-\u9fff]", text):
        return "zh"
    words = _WORD.findall(text.lower())
    if not words:
        return "en"
    scores = {lang: sum(w in stop for w in words) for lang, stop in _STOPWORDS.items()}
    best = max(scores, key=lambda k: scores[k])
    return best if scores[best] > 0 else "en"


def split_translation(raw: str | None) -> Text:
    """Google's dataset stores foreign reviews as "(Translated by Google) ... (Original) ..."."""
    if not raw:
        return Text(None, None, "en")
    m = _TRANSLATED.match(raw.strip())
    if m:
        original = m.group("original").strip()
        return Text(original, m.group("translation").strip(), detect_language(original))
    return Text(raw.strip(), None, detect_language(raw))


# --- Topics --------------------------------------------------------------------------------

TOPICS: dict[str, tuple[str, ...]] = {
    "Food & drinks": (
        "food",
        "meal",
        "dish",
        "menu",
        "taste",
        "tasty",
        "delicious",
        "flavor",
        "flavour",
        "breakfast",
        "lunch",
        "dinner",
        "brunch",
        "drink",
        "cocktail",
        "coffee",
        "beer",
        "wine",
        "shrimp",
        "steak",
        "fish",
        "burger",
        "pizza",
        "dessert",
        "cheesecake",
        "portion",
        "essen",
        "speise",
        "lecker",
        "getränk",
        "kaffee",
        "frühstück",
    ),
    "Service": (
        "service",
        "served",
        "attentive",
        "order",
        "reservation",
        "check-in",
        "check in",
        "checkout",
        "front desk",
        "concierge",
        "bedienung",
        "reservierung",
    ),
    "Staff": (
        "staff",
        "employee",
        "server",
        "waiter",
        "waitress",
        "bartender",
        "manager",
        "host",
        "hostess",
        "crew",
        "team",
        "rude",
        "friendly",
        "personal",
        "mitarbeiter",
        "kellner",
    ),
    "Wait time": (
        "wait",
        "waited",
        "waiting",
        "line",
        "queue",
        "slow",
        "took forever",
        "minutes",
        "hour wait",
        "warten",
        "wartezeit",
    ),
    "Price & value": (
        "price",
        "pricey",
        "expensive",
        "overpriced",
        "cheap",
        "value",
        "worth",
        "cost",
        "affordable",
        "fee",
        "$",
        "preis",
        "teuer",
        "günstig",
    ),
    "Cleanliness": (
        "clean",
        "dirty",
        "filthy",
        "smell",
        "stain",
        "bathroom",
        "restroom",
        "hygiene",
        "sauber",
        "schmutzig",
        "dreckig",
    ),
    "Atmosphere": (
        "atmosphere",
        "ambiance",
        "ambience",
        "vibe",
        "music",
        "decor",
        "cozy",
        "noisy",
        "loud",
        "view",
        "sunset",
        "romantic",
        "atmosphäre",
        "gemütlich",
    ),
    "Rooms & stay": (
        "room",
        "bed",
        "suite",
        "balcony",
        "pool",
        "resort",
        "hotel",
        "stay",
        "stayed",
        "elevator",
        "lobby",
        "towel",
        "zimmer",
        "bett",
    ),
    "Location & parking": (
        "location",
        "parking",
        "park",
        "beach",
        "walking distance",
        "located",
        "access",
        "lage",
        "parkplatz",
        "strand",
    ),
}


# Whole words only ("wait" must not match "waitress"); "$" is matched as a price sign.
_TOPIC_PATTERNS = {
    topic: re.compile(
        "|".join(r"\$" if w == "$" else rf"\b{re.escape(w)}s?\b" for w in words), re.I
    )
    for topic, words in TOPICS.items()
}


def detect_topics(text: str | None) -> list[str]:
    if not text:
        return []
    return [topic for topic, pattern in _TOPIC_PATTERNS.items() if pattern.search(text)][:4]


# --- Phrases -------------------------------------------------------------------------------

# Adjective -> canonical word in the phrase.
_POSITIVE = {
    **dict.fromkeys(
        (
            "great",
            "amazing",
            "awesome",
            "excellent",
            "fantastic",
            "wonderful",
            "outstanding",
            "incredible",
            "best",
            "superb",
            "toll",
            "super",
            "hervorragend",
        ),
        "Great",
    ),
    **dict.fromkeys(
        ("friendly", "kind", "welcoming", "polite", "courteous", "freundlich"), "Friendly"
    ),
    **dict.fromkeys(("helpful", "attentive", "hilfsbereit", "aufmerksam"), "Attentive"),
    **dict.fromkeys(("fast", "quick", "prompt", "schnell", "schnelle"), "Fast"),
    **dict.fromkeys(("delicious", "tasty", "yummy", "lecker", "leckeres"), "Delicious"),
    **dict.fromkeys(("fresh", "frisch", "frische"), "Fresh"),
    **dict.fromkeys(("clean", "spotless", "sauber"), "Clean"),
    **dict.fromkeys(
        ("beautiful", "stunning", "gorgeous", "breathtaking", "schön", "schöne"), "Beautiful"
    ),
    **dict.fromkeys(("reasonable", "fair", "affordable"), "Fair"),
    **dict.fromkeys(("relaxing", "cozy", "cosy", "chill", "gemütlich"), "Relaxing"),
    **dict.fromkeys(("generous", "huge", "big", "large"), "Generous"),
    **dict.fromkeys(("good", "nice", "gut", "gute", "guter", "gutes"), "Good"),
}
_NEGATIVE = {
    **dict.fromkeys(("rude", "unfriendly", "impolite", "unprofessional", "unfreundlich"), "Rude"),
    **dict.fromkeys(("slow", "langsam"), "Slow"),
    **dict.fromkeys(("dirty", "filthy", "gross", "smelly", "schmutzig", "dreckig"), "Dirty"),
    **dict.fromkeys(("expensive", "overpriced", "pricey", "teuer"), "Overpriced"),
    **dict.fromkeys(("cold", "lukewarm", "kalt"), "Cold"),
    **dict.fromkeys(("bland", "tasteless", "flavorless"), "Bland"),
    **dict.fromkeys(("long", "lange", "endless"), "Long"),
    **dict.fromkeys(("small", "tiny", "klein"), "Small"),
    **dict.fromkeys(("noisy", "loud", "laut"), "Noisy"),
    **dict.fromkeys(
        (
            "terrible",
            "horrible",
            "awful",
            "bad",
            "poor",
            "worst",
            "disappointing",
            "mediocre",
            "schlecht",
            "schlechte",
            "schlechter",
        ),
        "Poor",
    ),
    **dict.fromkeys(("old", "outdated", "rundown", "run-down", "dated"), "Outdated"),
    **dict.fromkeys(("crowded", "packed", "overcrowded", "voll"), "Crowded"),
    **dict.fromkeys(
        ("salty", "greasy", "oily", "soggy", "overcooked", "undercooked"), "Badly cooked"
    ),
}
# Noun -> how it appears in the phrase.
_NOUNS = {
    **dict.fromkeys(("food", "meal", "meals", "dishes", "dish", "essen"), "food"),
    **dict.fromkeys(
        (
            "staff",
            "employees",
            "server",
            "servers",
            "waiter",
            "waitress",
            "waitstaff",
            "bartender",
            "bartenders",
            "crew",
            "team",
            "personal",
            "mitarbeiter",
        ),
        "staff",
    ),
    **dict.fromkeys(("service", "bedienung"), "service"),
    **dict.fromkeys(("wait", "waits", "line", "lines", "queue", "wartezeit"), "wait"),
    **dict.fromkeys(("price", "prices", "preise"), "prices"),
    **dict.fromkeys(("view", "views", "sunset", "aussicht"), "view"),
    **dict.fromkeys(("beach", "strand"), "beach"),
    **dict.fromkeys(("pool", "pools"), "pool"),
    **dict.fromkeys(("room", "rooms", "zimmer"), "rooms"),
    **dict.fromkeys(("drinks", "cocktails", "drink", "cocktail", "getränke"), "drinks"),
    **dict.fromkeys(("portions", "portion", "servings"), "portions"),
    **dict.fromkeys(
        ("atmosphere", "ambiance", "ambience", "vibe", "vibes", "atmosphäre"), "atmosphere"
    ),
    **dict.fromkeys(("location", "spot", "lage"), "location"),
    **dict.fromkeys(("parking", "parkplatz"), "parking"),
    **dict.fromkeys(("breakfast", "frühstück"), "breakfast"),
    **dict.fromkeys(("coffee", "kaffee"), "coffee"),
    **dict.fromkeys(("shrimp", "seafood", "fish"), "seafood"),
    **dict.fromkeys(("bathroom", "bathrooms", "restroom", "restrooms"), "bathrooms"),
    **dict.fromkeys(("beds", "bed"), "beds"),
    **dict.fromkeys(("music",), "music"),
    **dict.fromkeys(("value",), "value"),
}
# Combinations that read wrong ("Fast food", "Long food").
_ALLOWED = {
    "Fast": {"service", "staff"},
    "Slow": {"service", "staff"},
    "Long": {"wait"},
    "Fair": {"prices", "value", "portions"},
    "Overpriced": {"food", "drinks", "rooms", "parking", "breakfast", "coffee", "seafood"},
    "Generous": {"portions"},
    "Good": {
        "food",
        "service",
        "value",
        "prices",
        "coffee",
        "drinks",
        "breakfast",
        "seafood",
        "location",
        "atmosphere",
        "music",
        "view",
    },
    "Small": {"portions", "rooms", "pool", "beach", "bathrooms"},
    "Friendly": {"staff", "service"},
    "Rude": {"staff", "service"},
    "Attentive": {"staff", "service"},
    "Delicious": {"food", "drinks", "breakfast", "coffee", "seafood"},
    "Bland": {"food", "breakfast", "seafood"},
    "Badly cooked": {"food", "seafood", "breakfast"},
    "Cold": {"food", "coffee", "breakfast", "seafood"},
    "Noisy": {"rooms", "atmosphere", "music", "location"},
    "Crowded": {"beach", "pool", "location"},
    "Relaxing": {"atmosphere", "beach", "pool", "music", "location"},
}
_NEGATORS = {"not", "never", "no", "nicht", "kein", "keine", "wasn't", "isn't", "weren't"}
_INTENSIFIERS = {
    "very",
    "so",
    "super",
    "really",
    "extremely",
    "incredibly",
    "too",
    "quite",
    "pretty",
    "sehr",
    "echt",
    "wirklich",
    "always",
    "immer",
}
_LINKS = {"is", "was", "are", "were", "ist", "war", "waren", "sind"}
_TOKEN = re.compile(r"[a-zà-ÿäöüß'-]+")


@dataclass
class Phrases:
    praise: list[str] = field(default_factory=list)
    complaints: list[str] = field(default_factory=list)

    def as_dict(self) -> dict:
        return {"praise": self.praise, "complaints": self.complaints}


def _add(out: Phrases, adjective: str, noun: str) -> None:
    allowed = _ALLOWED.get(adjective)
    if allowed is not None and noun not in allowed:
        return
    if adjective in _POSITIVE.values():
        target = out.praise
    else:
        target = out.complaints
    phrase = f"{adjective} {noun}"
    if phrase not in target:
        target.append(phrase)


def extract_phrases(text: str | None) -> Phrases:
    """Adjective + noun pairs such as "Friendly staff" or "Long wait", in either order."""
    out = Phrases()
    if not text:
        return out
    for sentence in re.split(r"[.!?;\n]+", text.lower()):
        tokens = _TOKEN.findall(sentence)
        for i, tok in enumerate(tokens):
            adj = _POSITIVE.get(tok) or _NEGATIVE.get(tok)
            if not adj or any(t in _NEGATORS for t in tokens[max(0, i - 3) : i]):
                continue
            # "friendly staff", "great, fresh food"
            for t in tokens[i + 1 : i + 3]:
                if t in _NOUNS:
                    _add(out, adj, _NOUNS[t])
                    break
            # "the staff was very friendly"
            window = tokens[max(0, i - 4) : i]
            for j in range(len(window) - 1, -1, -1):
                if window[j] in _NOUNS and (
                    any(w in _LINKS for w in window[j + 1 :])
                    and all(w in _LINKS or w in _INTENSIFIERS for w in window[j + 1 :])
                ):
                    _add(out, adj, _NOUNS[window[j]])
                    break
    return Phrases(out.praise[:4], out.complaints[:4])


# --- Sentiment -----------------------------------------------------------------------------


def sentiment_score(rating: int) -> float:
    """-1..1 from the star rating; the dashboard groups 4-5 positive, 3 neutral, 1-2 negative."""
    return (rating - 3) / 2


def sentiment_label(rating: int) -> str:
    return "positive" if rating >= 4 else "neutral" if rating == 3 else "negative"
