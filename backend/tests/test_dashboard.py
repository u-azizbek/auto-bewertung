"""Analytics, review actions, alerts and settings, against the real Postgres (rolled back)."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.analysis import text
from app.api.routes import reviews as reviews_routes
from app.core import security
from app.db.session import engine, get_db
from app.main import app
from app.models import (
    Alert,
    AlertKind,
    DraftStatus,
    Location,
    Membership,
    Organization,
    ReplyDraft,
    ReplySource,
    Review,
    ReviewStatus,
    Role,
    User,
)
from app.pipeline import template_drafter
from app.schemas.settings import AiSettings


def test_topics_match_whole_words():
    assert "Wait time" not in text.detect_topics("Our waitress was lovely")
    assert "Wait time" in text.detect_topics("We had to wait an hour")


def test_phrases_in_both_orders_and_negation():
    p = text.extract_phrases("The staff was very friendly. Rude waiter though. Not great food.")
    assert "Friendly staff" in p.praise
    assert "Rude staff" in p.complaints
    assert "Great food" not in p.praise


def test_google_translation_is_split():
    t = text.split_translation("(Translated by Google) Very good\n\n(Original)\nとても良い")
    assert (t.original, t.translation, t.language) == ("とても良い", "Very good", "ja")


def test_template_reply_respects_settings():
    s = AiSettings(sign_off="Mahalo", contact_channel="care@example.test", avoid_words=["sorry"])
    reply = template_drafter.compose_reply(
        author="Kim Lee", rating=2, language="en", topics=["Wait time"], settings=s
    )
    assert reply.startswith("Hi Kim,") and reply.endswith("Mahalo")
    assert "care@example.test" in reply
    assert "sorry" not in reply.lower()
    german = template_drafter.compose_reply(
        author="Anna", rating=5, language="de", topics=[], settings=AiSettings(tone="formal")
    )
    assert "Ihre" in german
    happy = template_drafter.compose_reply(
        author="Kim", rating=5, language="en", topics=["Wait time"], settings=AiSettings()
    )
    assert "wait" not in happy.lower()


@pytest.fixture
def db():
    try:
        conn = engine.connect()
    except OperationalError:
        pytest.skip("database not reachable")
    outer = conn.begin()
    session = Session(
        bind=conn,
        join_transaction_mode="create_savepoint",
        autoflush=False,
        expire_on_commit=False,
    )
    app.dependency_overrides[get_db] = lambda: session
    yield session
    app.dependency_overrides.clear()
    session.close()
    outer.rollback()
    conn.close()


@pytest.fixture
def world(db: Session, monkeypatch):
    monkeypatch.setattr(reviews_routes.publish_draft, "delay", lambda *_: None)
    monkeypatch.setattr(reviews_routes.process_review_task, "delay", lambda *_: None)
    monkeypatch.setattr(reviews_routes.get_settings(), "anthropic_api_key", "")
    org = Organization(name=f"Sim {uuid.uuid4().hex[:6]}", is_simulation=True, ai_settings={})
    other = Organization(name=f"Other {uuid.uuid4().hex[:6]}")
    db.add_all([org, other])
    db.flush()
    loc = Location(organization_id=org.id, name="Beach Bar", city="Honolulu", brand_context={})
    db.add(loc)
    db.flush()
    now = datetime.now(UTC)
    reviews = []
    for i, (stars, days, replied) in enumerate(
        [(5, 1, True), (4, 3, False), (2, 5, False), (5, 40, True), (1, 50, False)]
    ):
        r = Review(
            location_id=loc.id,
            google_review_name=f"sim/test/{uuid.uuid4()}",
            reviewer_display_name=f"Guest {i}",
            star_rating=stars,
            comment="Friendly staff and great food" if stars >= 4 else "Long wait, cold food",
            language="en",
            review_created_at=now - timedelta(days=days),
            topics=text.detect_topics("staff food wait"),
            phrases=text.extract_phrases(
                "Friendly staff and great food" if stars >= 4 else "Long wait, cold food"
            ).as_dict(),
            status=ReviewStatus.published if replied else ReviewStatus.drafted,
        )
        if replied:
            r.existing_reply = "Mahalo!"
            r.replied_at = r.review_created_at + timedelta(hours=6)
            r.reply_source = ReplySource.manual
        db.add(r)
        db.flush()
        if not replied:
            db.add(
                ReplyDraft(
                    review_id=r.id,
                    status=DraftStatus.pending,
                    generated_text="Thanks!",
                    model="template-v1",
                    prompt_version="x",
                    guardrail_flags=[],
                )
            )
        reviews.append(r)
    db.flush()
    user = User(
        email=f"o-{uuid.uuid4().hex[:6]}@example.test", full_name="Owner", password_hash="x"
    )
    db.add(user)
    db.flush()
    db.add(Membership(user_id=user.id, organization_id=org.id, role=Role.owner))
    db.add(
        Alert(
            organization_id=org.id, kind=AlertKind.warning, rule="low_rating", title="t", body="b"
        )
    )
    db.flush()
    client = TestClient(app)
    client.cookies.set(security.SESSION_COOKIE, security.create_session_token(user.id, "x"))
    return {"org": org, "other": other, "loc": loc, "reviews": reviews, "client": client}


def test_overview_numbers(world):
    c, org = world["client"], world["org"]
    d = c.get(
        "/api/v1/dashboard/overview", params={"organization_id": org.id, "range": "30d"}
    ).json()
    assert d["current"]["count"] == 3
    assert d["previous"]["count"] == 2
    assert round(d["current"]["response_rate"]) == 33
    assert d["current"]["avg_response_hours"] == pytest.approx(6, abs=0.01)
    assert d["queue"]["drafted"] == 3
    assert d["series"]["unit"] == "day" and len(d["series"]["items"]) == 30
    assert {"phrase": "Friendly staff", "count": 2} in d["phrases"]["praise"]


def test_other_organizations_are_not_found(world):
    c = world["client"]
    assert (
        c.get(
            "/api/v1/dashboard/overview", params={"organization_id": world["other"].id}
        ).status_code
        == 404
    )
    assert c.get("/api/v1/alerts", params={"organization_id": world["other"].id}).status_code == 404


def test_insights_reports_analytics(world):
    c, org = world["client"], world["org"]
    ins = c.get("/api/v1/dashboard/insights", params={"organization_id": org.id}).json()
    assert ins["topics"] and len(ins["months"]["items"]) == 12
    rep = c.get("/api/v1/dashboard/reports", params={"organization_id": org.id}).json()
    assert len(rep["items"]) == 6 and rep["items"][0]["in_progress"]
    ana = c.get("/api/v1/dashboard/analytics", params={"organization_id": org.id}).json()
    assert ana["current"]["sources"]["manual"] == 1


def test_inbox_tabs_and_actions(world):
    c, org, reviews = world["client"], world["org"], world["reviews"]
    page = c.get("/api/v1/reviews", params={"organization_id": org.id, "tab": "needs_reply"}).json()
    assert page["total"] == 3 and page["counts"]["published"] == 2
    target = reviews[1]
    draft_id = next(
        d["id"] for d in page["items"] if d["id"] == str(target.id) for d in d["drafts"]
    )
    assert c.patch(f"/api/v1/reviews/drafts/{draft_id}", json={"text": "Edited"}).status_code == 200
    r = c.post(f"/api/v1/reviews/drafts/{draft_id}/approve", json={"final_text": "Edited"})
    assert r.json()["status"] == "published"
    got = c.get(f"/api/v1/reviews/{target.id}").json()
    assert (got["status"], got["reply_source"], got["existing_reply"]) == (
        "published",
        "ai_edited",
        "Edited",
    )

    assert c.post(f"/api/v1/reviews/{reviews[2].id}/skip").json()["status"] == "ignored"
    manual = c.post(f"/api/v1/reviews/{reviews[4].id}/reply", json={"text": "Sorry to hear"}).json()
    assert (manual["status"], manual["reply_source"]) == ("published", "manual")
    assert c.post(f"/api/v1/reviews/{reviews[4].id}/skip").status_code == 409


def test_regenerate_makes_a_new_template_draft(world):
    c, review = world["client"], world["reviews"][1]
    got = c.post(f"/api/v1/reviews/{review.id}/regenerate").json()
    assert got["status"] == "drafted"
    statuses = [d["status"] for d in got["drafts"]]
    assert statuses.count("pending") == 1 and "rejected" in statuses


def test_settings_alerts_and_preview(world):
    c, org = world["client"], world["org"]
    saved = c.put(f"/api/v1/organizations/{org.id}/ai-settings", json={"tone": "formal"}).json()
    assert saved["ai_settings"]["tone"] == "formal"
    assert (
        c.put(f"/api/v1/organizations/{org.id}/ai-settings", json={"tone": "rude"}).status_code
        == 422
    )
    preview = c.post(
        f"/api/v1/organizations/{org.id}/ai-settings/preview",
        json={"settings": {"sign_off": "Aloha"}},
    ).json()
    assert len(preview) == 3 and all(p["reply"].endswith("Aloha") for p in preview)
    alerts = c.get("/api/v1/alerts", params={"organization_id": org.id}).json()
    assert len(alerts) == 1 and not alerts[0]["read"]
    assert c.post(f"/api/v1/alerts/{alerts[0]['id']}/read", json={"read": True}).json()["read"]


def test_location_patch_and_stats(world):
    c, org, loc = world["client"], world["org"], world["loc"]
    r = c.patch(
        f"/api/v1/locations/{loc.id}", json={"name": "Sunset Bar", "auto_publish_enabled": True}
    )
    assert r.json()["name"] == "Sunset Bar"
    assert c.patch(f"/api/v1/locations/{loc.id}", json={"persona_key": "pirate"}).status_code == 422
    stats = c.get("/api/v1/locations/stats", params={"organization_id": org.id}).json()
    assert stats[0]["review_count"] == 5 and stats[0]["waiting"] == 3
