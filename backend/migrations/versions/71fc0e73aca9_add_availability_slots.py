"""Persist tutor availability in timezone-aware intervals."""

import sqlalchemy as sa
from alembic import op

revision = "71fc0e73aca9"
down_revision = "51b3ae07ea4d"
branch_labels = None
depends_on = None

id_type = sa.BigInteger().with_variant(sa.Integer(), "sqlite")


def upgrade() -> None:
    op.create_table(
        "availability_slots",
        sa.Column("id_availability_slot", id_type, primary_key=True),
        sa.Column("tutor_id", id_type, sa.ForeignKey("users.id_user"), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("removed_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("starts_at < ends_at", name="positive_duration"),
        sa.CheckConstraint("status IN ('free', 'reserved', 'booked', 'removed')", name="status"),
    )
    op.create_index("ix_availability_slots_tutor_start", "availability_slots", ["tutor_id", "starts_at"])


def downgrade() -> None:
    op.drop_table("availability_slots")
