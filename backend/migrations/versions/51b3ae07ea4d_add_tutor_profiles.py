"""Persist owned tutor profiles and qualification claims."""

import sqlalchemy as sa
from alembic import op

revision = "51b3ae07ea4d"
down_revision = "730d1b75c497"
branch_labels = None
depends_on = None

id_type = sa.BigInteger().with_variant(sa.Integer(), "sqlite")


def upgrade() -> None:
    op.create_table(
        "tutor_profiles",
        sa.Column("id_tutor_profile", id_type, primary_key=True),
        sa.Column("tutor_id", id_type, sa.ForeignKey("users.id_user", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("experience_description", sa.Text(), nullable=False),
        sa.Column("profile_image_id", id_type, sa.ForeignKey("stored_files.id_stored_file")),
    )
    op.create_table(
        "qualifications",
        sa.Column("id_qualification", id_type, primary_key=True),
        sa.Column("tutor_profile_id", id_type, sa.ForeignKey("tutor_profiles.id_tutor_profile", ondelete="CASCADE"), nullable=False),
        sa.Column("label", sa.Text(), nullable=False),
        sa.Column("proof_file_id", id_type, sa.ForeignKey("stored_files.id_stored_file")),
        sa.Column("verification_status", sa.Text(), nullable=False),
    )
    op.create_index("ix_qualifications_tutor_profile_id", "qualifications", ["tutor_profile_id"])


def downgrade() -> None:
    op.drop_table("qualifications")
    op.drop_table("tutor_profiles")
