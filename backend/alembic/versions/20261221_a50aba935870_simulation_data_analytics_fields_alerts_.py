"""simulation data, analytics fields, alerts, settings

Revision ID: a50aba935870
Revises: b7e2c1a4d5f0
Create Date: 2026-12-21 15:39:32.247670
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "a50aba935870"
down_revision: str | None = "b7e2c1a4d5f0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

EMPTY_JSON = sa.text("'{}'::jsonb")


def upgrade() -> None:
    op.execute("ALTER TYPE review_status ADD VALUE IF NOT EXISTS 'unanswered'")
    reply_source = postgresql.ENUM("ai", "ai_edited", "manual", name="reply_source")
    reply_source.create(op.get_bind(), checkfirst=True)
    alert_kind = postgresql.ENUM("critical", "warning", "info", "good", name="alert_kind")
    alert_kind.create(op.get_bind(), checkfirst=True)

    op.create_table(
        "alerts",
        sa.Column("organization_id", sa.Uuid(), nullable=False),
        sa.Column("location_id", sa.Uuid(), nullable=True),
        sa.Column("review_id", sa.Uuid(), nullable=True),
        sa.Column(
            "kind", postgresql.ENUM(name="alert_kind", create_type=False), nullable=False
        ),
        sa.Column("rule", sa.String(length=50), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("href", sa.String(length=300), nullable=True),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(["location_id"], ["locations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["organization_id"], ["organizations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["review_id"], ["reviews.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_alerts_org_created", "alerts", ["organization_id", "created_at"])

    op.add_column("locations", sa.Column("city", sa.String(length=120), nullable=True))
    op.add_column("locations", sa.Column("address", sa.String(length=300), nullable=True))
    op.add_column(
        "locations", sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column(
        "organizations",
        sa.Column("ai_settings", postgresql.JSONB(), server_default=EMPTY_JSON, nullable=False),
    )
    op.add_column(
        "organizations",
        sa.Column("alert_rules", postgresql.JSONB(), server_default=EMPTY_JSON, nullable=False),
    )
    op.add_column(
        "organizations",
        sa.Column("is_simulation", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.add_column("reviews", sa.Column("translation", sa.Text(), nullable=True))
    op.add_column(
        "reviews",
        sa.Column("phrases", postgresql.JSONB(), server_default=EMPTY_JSON, nullable=False),
    )
    op.add_column("reviews", sa.Column("replied_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "reviews",
        sa.Column(
            "reply_source",
            postgresql.ENUM(name="reply_source", create_type=False),
            nullable=True,
        ),
    )
    op.add_column("reviews", sa.Column("replied_by", sa.String(length=200), nullable=True))
    op.create_index(
        "ix_reviews_location_created", "reviews", ["location_id", "review_created_at"]
    )
    op.add_column(
        "users",
        sa.Column("preferences", postgresql.JSONB(), server_default=EMPTY_JSON, nullable=False),
    )

    # Reviews published before this revision: the published draft's text is the reply.
    op.execute(
        """
        UPDATE reviews r SET
          existing_reply = COALESCE(r.existing_reply, d.final_text, d.generated_text),
          replied_at = COALESCE(d.published_at, d.updated_at),
          reply_source = CASE WHEN d.final_text IS NULL OR d.final_text = d.generated_text
                              THEN 'ai'::reply_source ELSE 'ai_edited'::reply_source END
        FROM reply_drafts d
        WHERE d.review_id = r.id AND d.status = 'published' AND r.replied_at IS NULL
        """
    )


def downgrade() -> None:
    op.drop_column("users", "preferences")
    op.drop_index("ix_reviews_location_created", table_name="reviews")
    for col in ("replied_by", "reply_source", "replied_at", "phrases", "translation"):
        op.drop_column("reviews", col)
    for col in ("is_simulation", "alert_rules", "ai_settings"):
        op.drop_column("organizations", col)
    for col in ("last_synced_at", "address", "city"):
        op.drop_column("locations", col)
    op.drop_index("ix_alerts_org_created", table_name="alerts")
    op.drop_table("alerts")
    postgresql.ENUM(name="alert_kind").drop(op.get_bind(), checkfirst=True)
    postgresql.ENUM(name="reply_source").drop(op.get_bind(), checkfirst=True)
    # Postgres can't drop an enum value; 'unanswered' stays in review_status.
