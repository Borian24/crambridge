"""Add user accounts and learner libraries."""

import sqlalchemy as sa
from alembic import op

revision = "0e122a0d4c19"
down_revision = "dde59752d7ad"
branch_labels = None
depends_on = None

id_type = sa.BigInteger().with_variant(sa.Integer(), "sqlite")


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id_user", id_type, primary_key=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("email", sa.Text(), nullable=False, unique=True),
        sa.Column("password_hash", sa.Text()),
        sa.Column("role", sa.Text(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("birth_date", sa.Date()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("email_verified_at", sa.DateTime(timezone=True)),
        sa.Column("deletion_requested_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint(
            "role IN ('learner', 'parent', 'tutor', 'moderator')", name="role"
        ),
        sa.CheckConstraint(
            "status IN ('pending_email_verification', 'awaiting_parent_link', "
            "'active', 'suspended', 'deletion_requested', 'deleted')",
            name="status",
        ),
        sa.CheckConstraint("email = lower(trim(email))", name="normalized_email"),
    )
    op.create_table(
        "user_libraries",
        sa.Column("id_user_library", id_type, primary_key=True),
        sa.Column(
            "learner_id", id_type, sa.ForeignKey("users.id_user", ondelete="CASCADE"),
            nullable=False, unique=True,
        ),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("user_libraries")
    op.drop_table("users")
