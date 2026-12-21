"""Organization scoping and roles, against the real Postgres.

Each test runs inside a transaction that is rolled back, so the dev data is untouched.
Skipped when the database isn't reachable (e.g. `make test` without the stack running).
"""

import uuid
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.api.routes import reviews as reviews_routes
from app.core import security
from app.db.session import engine, get_db
from app.main import app
from app.models import (
    DraftStatus,
    Location,
    Membership,
    Organization,
    ReplyDraft,
    Review,
    ReviewStatus,
    Role,
    User,
)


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
    yield session
    session.close()
    outer.rollback()
    conn.close()


@pytest.fixture
def world(db: Session, monkeypatch):
    """Two organizations, each with one location, one review and one pending draft."""
    monkeypatch.setattr(reviews_routes.process_review_task, "delay", lambda *_: None)
    monkeypatch.setattr(reviews_routes.publish_draft, "delay", lambda *_: None)
    app.dependency_overrides[get_db] = lambda: db

    out: dict = {}
    for key in ("a", "b"):
        org = Organization(name=f"Org {key} {uuid.uuid4().hex[:6]}")
        db.add(org)
        db.flush()
        loc = Location(organization_id=org.id, name=f"Location {key}", brand_context={})
        db.add(loc)
        db.flush()
        review = Review(
            location_id=loc.id,
            google_review_name=f"manual/{uuid.uuid4()}",
            star_rating=5,
            comment="Great",
            review_created_at=datetime.now(UTC),
            topics=[],
            status=ReviewStatus.drafted,
        )
        db.add(review)
        db.flush()
        draft = ReplyDraft(
            review_id=review.id,
            status=DraftStatus.pending,
            generated_text="Thank you!",
            guardrail_flags=[],
            model="test",
            prompt_version="test",
        )
        db.add(draft)
        db.flush()
        out[key] = {"org": org, "location": loc, "review": review, "draft": draft}
    db.commit()
    yield out
    app.dependency_overrides.clear()


def client_for(db: Session, org: Organization | None, role: Role | None) -> tuple[TestClient, User]:
    user = User(email=f"{uuid.uuid4().hex[:10]}@example.com", password_hash="x")
    db.add(user)
    db.flush()
    if org is not None and role is not None:
        db.add(Membership(user_id=user.id, organization_id=org.id, role=role))
    db.commit()
    client = TestClient(app)
    client.cookies.set(security.SESSION_COOKIE, security.create_session_token(user.id, "x"))
    return client, user


def test_lists_only_own_organization(db, world):
    client, _ = client_for(db, world["a"]["org"], Role.viewer)
    own = {"organization_id": str(world["a"]["org"].id), "limit": 100}
    review_ids = {r["id"] for r in client.get("/api/v1/reviews", params=own).json()["items"]}
    location_ids = {loc["id"] for loc in client.get("/api/v1/locations").json()}
    assert str(world["a"]["review"].id) in review_ids
    assert str(world["b"]["review"].id) not in review_ids
    other = {"organization_id": str(world["b"]["org"].id)}
    assert client.get("/api/v1/reviews", params=other).status_code == 404
    assert location_ids == {str(world["a"]["location"].id)}


def test_user_without_organization_sees_nothing(db, world):
    client, _ = client_for(db, None, None)
    own = {"organization_id": str(world["a"]["org"].id)}
    assert client.get("/api/v1/reviews", params=own).status_code == 404
    assert client.get("/api/v1/locations").json() == []


def test_other_organizations_reviews_are_not_found(db, world):
    client, _ = client_for(db, world["a"]["org"], Role.owner)
    other = world["b"]
    assert client.get(f"/api/v1/reviews/{other['review'].id}").status_code == 404
    assert client.post(f"/api/v1/reviews/{other['review'].id}/reprocess").status_code == 404
    approve = client.post(
        f"/api/v1/reviews/drafts/{other['draft'].id}/approve", json={"final_text": "Hi"}
    )
    assert approve.status_code == 404
    manual = client.post(
        "/api/v1/reviews/manual",
        json={"location_id": str(other["location"].id), "star_rating": 5, "comment": "Hi"},
    )
    assert manual.status_code == 404
    location = client.post(
        "/api/v1/locations", json={"organization_id": str(other["org"].id), "name": "Sneaky"}
    )
    assert location.status_code == 404


@pytest.mark.parametrize("role", [Role.agent, Role.viewer])
def test_agents_and_viewers_cannot_approve(db, world, role):
    client, _ = client_for(db, world["a"]["org"], role)
    draft = world["a"]["draft"]
    response = client.post(f"/api/v1/reviews/drafts/{draft.id}/approve", json={"final_text": "Hi"})
    assert response.status_code == 403
    db.refresh(draft)
    assert draft.status == DraftStatus.pending


@pytest.mark.parametrize("role", [Role.owner, Role.manager])
def test_owners_and_managers_can_approve(db, world, role):
    client, user = client_for(db, world["a"]["org"], role)
    draft = world["a"]["draft"]
    response = client.post(f"/api/v1/reviews/drafts/{draft.id}/approve", json={"final_text": "Hi"})
    assert response.status_code == 202
    db.refresh(draft)
    # Manual reviews aren't on Google, so approving publishes the reply right away.
    assert draft.status == DraftStatus.published
    assert draft.approved_by_id == user.id


def test_viewers_cannot_add_reviews_but_agents_can(db, world):
    body = {"location_id": str(world["a"]["location"].id), "star_rating": 4, "comment": "Nice"}
    viewer, _ = client_for(db, world["a"]["org"], Role.viewer)
    agent, _ = client_for(db, world["a"]["org"], Role.agent)
    assert viewer.post("/api/v1/reviews/manual", json=body).status_code == 403
    assert agent.post("/api/v1/reviews/manual", json=body).status_code == 201


def test_only_owners_and_managers_add_locations(db, world):
    body = {"organization_id": str(world["a"]["org"].id), "name": "New shop"}
    agent, _ = client_for(db, world["a"]["org"], Role.agent)
    manager, _ = client_for(db, world["a"]["org"], Role.manager)
    assert agent.post("/api/v1/locations", json=body).status_code == 403
    assert manager.post("/api/v1/locations", json=body).status_code == 201
