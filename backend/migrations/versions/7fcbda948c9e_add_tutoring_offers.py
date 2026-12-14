"""Add tutoring offer drafts and catalogue values."""

import sqlalchemy as sa
from alembic import op

revision = "7fcbda948c9e"
down_revision = "71fc0e73aca9"
branch_labels = None
depends_on = None

id_type = sa.BigInteger().with_variant(sa.Integer(), "sqlite")


def upgrade() -> None:
    subjects = op.create_table(
        "subjects",
        sa.Column("id_subject", id_type, primary_key=True),
        sa.Column("name", sa.Text(), unique=True, nullable=False),
    )
    levels = op.create_table(
        "education_levels",
        sa.Column("id_education_level", id_type, primary_key=True),
        sa.Column("name", sa.Text(), unique=True, nullable=False),
    )
    op.bulk_insert(subjects, [{"name": value} for value in ("Mathematics", "Physics", "English", "Computer Science")])
    op.bulk_insert(levels, [{"name": value} for value in ("Primary School", "High School", "University", "Adult Education")])
    op.create_table(
        "tutoring_offers",
        sa.Column("id_tutoring_offer", id_type, primary_key=True),
        sa.Column("tutor_id", id_type, sa.ForeignKey("users.id_user"), nullable=False),
        sa.Column("education_level_id", id_type, sa.ForeignKey("education_levels.id_education_level")),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("lesson_format", sa.Text()),
        sa.Column("hourly_price_amount", sa.Numeric(12, 2)),
        sa.Column("lesson_conditions", sa.Text(), nullable=False),
        sa.Column("visibility_status", sa.Text(), nullable=False),
        sa.CheckConstraint("hourly_price_amount >= 0", name="nonnegative_price"),
        sa.CheckConstraint("lesson_format IN ('online', 'in_person', 'hybrid')", name="lesson_format"),
        sa.CheckConstraint("visibility_status IN ('draft', 'published', 'hidden')", name="visibility_status"),
    )
    op.create_index("ix_tutoring_offers_tutor_id", "tutoring_offers", ["tutor_id"])
    op.create_table(
        "tutoring_offer_subjects",
        sa.Column(
            "tutoring_offer_id", id_type, sa.ForeignKey("tutoring_offers.id_tutoring_offer", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("subject_id", id_type, sa.ForeignKey("subjects.id_subject"), primary_key=True),
    )


def downgrade() -> None:
    op.drop_table("tutoring_offer_subjects")
    op.drop_table("tutoring_offers")
    op.drop_table("education_levels")
    op.drop_table("subjects")
