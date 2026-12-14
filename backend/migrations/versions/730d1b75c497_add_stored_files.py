"""Persist private object metadata."""

import sqlalchemy as sa
from alembic import op

revision = "730d1b75c497"
down_revision = "530b1ea00c43"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "stored_files",
        sa.Column("id_stored_file", sa.BigInteger().with_variant(sa.Integer(), "sqlite"), primary_key=True),
        sa.Column("uploader_id", sa.BigInteger(), sa.ForeignKey("users.id_user"), nullable=False),
        sa.Column("record_type", sa.Text()),
        sa.Column("record_id", sa.BigInteger()),
        sa.Column("object_key", sa.Text(), unique=True, nullable=False),
        sa.Column("file_name", sa.Text(), nullable=False),
        sa.Column("media_type", sa.Text(), nullable=False),
        sa.Column("size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("status", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("uploaded_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("status IN ('pending', 'available', 'failed')", name="status"),
        sa.CheckConstraint("size_bytes > 0", name="positive_size"),
        sa.CheckConstraint(
            "(record_type IS NULL AND record_id IS NULL) OR "
            "(record_type IS NOT NULL AND record_id IS NOT NULL AND record_id > 0)",
            name="record_reference",
        ),
    )
    op.create_index("ix_stored_files_uploader_id", "stored_files", ["uploader_id"])


def downgrade() -> None:
    op.drop_table("stored_files")
