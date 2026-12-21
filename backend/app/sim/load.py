"""Load the extracted Hawaii reviews into a simulation organization.

    python -m app.sim.load data/hawaii --owner-email you@example.com [--reset]

- Creates the organization "Aloha Hospitality Group (simulation)" with six locations.
- Shifts every timestamp so the newest review is from about an hour ago. Run it again (with
  --reset) to bring the dates up to today.
- Owner replies from the dataset become published replies; older reviews without a reply are
  "unanswered"; reviews from the last two weeks without a reply go through the drafting
  pipeline, so the inbox and approvals have real work in them.
- Never talks to Google: these reviews can't be published anywhere.
"""

import argparse
import gzip
import json
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import delete, func, select

from app.analysis import text as analysis
from app.db.session import SessionLocal
from app.models import (
    Location,
    Membership,
    Organization,
    ReplySource,
    Review,
    ReviewStatus,
    Role,
    User,
)
from app.pipeline.orchestrator import process_review
from app.schemas.settings import AiSettings
from app.services.alerts import scan_organization

ORG_NAME = "Aloha Hospitality Group (simulation)"
RECENT = timedelta(days=21)
SIM_PREFIX = "sim/hawaii/"

DEFAULT_AI = AiSettings(
    tone="friendly",
    sign_off="Mahalo, the Aloha Hospitality team",
    business_context=(
        "Hospitality group in Hawaiʻi with two beach resorts and four restaurants. "
        "We care about aloha spirit, fresh local food and relaxed, friendly service."
    ),
    contact_channel="guest-care@aloha-hospitality.example",
    avoid_words=["refund", "discount", "free night", "compensation"],
)


def _anchor(times_ms: list[int]) -> datetime:
    """The moment that becomes "now".

    The dataset was collected at one point in time, so its last weeks are thin: reviews from just
    before the crawl are missing. Walk back from the end until the trailing 30 days look like a
    normal month again (80% of the median of the half year before), and cut there.
    """
    days = sorted({t // 86_400_000 for t in times_ms})
    per_day: dict[int, int] = {}
    for t in times_ms:
        per_day[t // 86_400_000] = per_day.get(t // 86_400_000, 0) + 1

    def trailing(day: int) -> int:
        return sum(per_day.get(d, 0) for d in range(day - 29, day + 1))

    last = days[-1]
    for day in range(last, last - 150, -1):
        history = sorted(trailing(d) for d in range(day - 210, day - 30, 7))
        if history and trailing(day) >= 0.8 * history[len(history) // 2]:
            return datetime.fromtimestamp((day + 1) * 86_400, UTC)
    return datetime.fromtimestamp(max(times_ms) / 1000, UTC)


def _reply_by(location: dict) -> str:
    return "Front desk team" if "resort" in location["key"] else "Restaurant manager"


def load(folder: Path, owner_email: str | None, reset: bool) -> None:
    locations = json.loads((folder / "locations.json").read_text(encoding="utf-8"))
    rows = [
        json.loads(line) for line in gzip.open(folder / "reviews.jsonl.gz", "rt", encoding="utf-8")
    ]
    now = datetime.now(UTC).replace(microsecond=0)
    anchor = _anchor([r["time"] for r in rows])
    shift = now - timedelta(minutes=50) - anchor
    cutoff_ms = anchor.timestamp() * 1000
    dropped = sum(r["time"] > cutoff_ms for r in rows)
    rows = [r for r in rows if r["time"] <= cutoff_ms]

    with SessionLocal() as db:
        existing = db.scalar(select(Organization).where(Organization.name == ORG_NAME))
        if existing and not reset:
            sys.exit(f"{ORG_NAME} already exists. Pass --reset to load it again.")
        if existing:
            # The database cascades from the organization to locations, reviews and alerts.
            db.execute(delete(Organization).where(Organization.id == existing.id))
            db.commit()

        org = Organization(
            name=ORG_NAME,
            is_simulation=True,
            ai_settings=DEFAULT_AI.model_dump(),
            alert_rules={},
        )
        db.add(org)
        db.flush()
        by_key: dict[str, Location] = {}
        for loc in locations:
            location = Location(
                organization_id=org.id,
                name=loc["name"],
                city=loc["city"],
                address=loc["address"],
                persona_key=loc["persona_key"],
                default_language="en",
                brand_context={},
                last_synced_at=now - timedelta(minutes=5),
            )
            db.add(location)
            by_key[loc["key"]] = location
        db.flush()
        meta = {loc["key"]: loc for loc in locations}

        seen: set[str] = set()
        recent: list[Review] = []
        for r in rows:
            name = f"{SIM_PREFIX}{r['location']}/{r['user_id']}/{r['time']}"
            if name in seen:
                continue
            seen.add(name)
            created = datetime.fromtimestamp(r["time"] / 1000, UTC) + shift
            parsed = analysis.split_translation(r.get("text"))
            source_text = parsed.translation or parsed.original
            review = Review(
                location_id=by_key[r["location"]].id,
                google_review_name=name,
                reviewer_display_name=(r.get("name") or "Google user").strip()[:200],
                star_rating=int(r["rating"]),
                comment=parsed.original,
                translation=parsed.translation,
                language=parsed.language,
                review_created_at=created,
                topics=analysis.detect_topics(source_text),
                phrases=analysis.extract_phrases(source_text).as_dict(),
                sentiment=analysis.sentiment_score(int(r["rating"])),
                status=ReviewStatus.unanswered,
            )
            resp = r.get("resp")
            replied = (
                datetime.fromtimestamp(resp["time"] / 1000, UTC) + shift
                if resp and resp.get("text")
                else None
            )
            # A reply dated after "now" hasn't happened yet in the simulation.
            if replied is not None and replied <= now:
                review.existing_reply = resp["text"].strip()
                review.replied_at = max(replied, created + timedelta(minutes=20))
                review.reply_source = ReplySource.manual
                review.replied_by = _reply_by(meta[r["location"]])
                review.status = ReviewStatus.published
            elif created > now - RECENT:
                review.status = ReviewStatus.new
                recent.append(review)
            db.add(review)
        db.commit()

        if owner_email:
            user = db.scalar(select(User).where(func.lower(User.email) == owner_email.lower()))
            if user is None:
                sys.exit(f"No user with email {owner_email}. Create the account first.")
            db.add(Membership(user_id=user.id, organization_id=org.id, role=Role.owner))
            db.commit()

        # Recent reviews without a reply go through the pipeline (template drafts without
        # an Anthropic key), which also raises alerts for low ratings.
        for review in recent:
            process_review(db, review.id)
        scan_organization(db, org, now=now)
        db.commit()

        total = db.scalar(
            select(func.count())
            .select_from(Review)
            .join(Location)
            .where(Location.organization_id == org.id)
        )
        print(
            f"Loaded {total} reviews into {ORG_NAME}: {len(recent)} recent ones went through "
            f"the pipeline; left out {dropped} from the dataset's thin last weeks."
        )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("folder", type=Path)
    parser.add_argument("--owner-email")
    parser.add_argument("--reset", action="store_true")
    args = parser.parse_args()
    load(args.folder, args.owner_email, args.reset)


if __name__ == "__main__":
    main()
