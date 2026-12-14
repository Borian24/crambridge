"""Persist private learning resource drafts."""

import sqlalchemy as sa
from alembic import op

revision = "612fc47ca061"
down_revision = "35ca743d6c31"
branch_labels = None
depends_on = None

id_type = sa.BigInteger().with_variant(sa.Integer(), "sqlite")


def upgrade() -> None:
    op.create_table(
        "learning_resources",
        sa.Column("id_learning_resource", id_type, primary_key=True),
        sa.Column("tutor_id", id_type, sa.ForeignKey("users.id_user"), nullable=False),
        sa.Column("stored_file_id", id_type, sa.ForeignKey("stored_files.id_stored_file"), unique=True),
        sa.Column("education_level_id", id_type, sa.ForeignKey("education_levels.id_education_level")),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("access_type", sa.Text(), nullable=False),
        sa.Column("base_amount", sa.Numeric(12, 2), nullable=False),
        sa.Column("visibility_status", sa.Text(), nullable=False),
        sa.CheckConstraint("access_type IN ('free', 'paid')", name="access_type"),
        sa.CheckConstraint("base_amount >= 0 AND (access_type = 'paid' OR base_amount = 0)", name="base_amount"),
    )
    op.create_index("ix_learning_resources_tutor_id", "learning_resources", ["tutor_id"])
    op.create_table(
        "learning_resource_subjects",
        sa.Column(
            "learning_resource_id", id_type, sa.ForeignKey("learning_resources.id_learning_resource", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("subject_id", id_type, sa.ForeignKey("subjects.id_subject"), primary_key=True),
    )


def downgrade() -> None:
    op.drop_table("learning_resource_subjects")
    op.drop_table("learning_resources")
