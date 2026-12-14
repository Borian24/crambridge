"""Track retired object removals and retries."""

import sqlalchemy as sa
from alembic import op

revision = "35ca743d6c31"
down_revision = "40c1b0491cfe"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "stored_files", sa.Column("removal_attempt_count", sa.Integer(), server_default="0", nullable=False),
    )
    op.add_column("stored_files", sa.Column("next_removal_attempt_at", sa.DateTime(timezone=True)))
    op.add_column("stored_files", sa.Column("removal_error", sa.Text()))
    op.drop_constraint(op.f("ck_stored_files_status"), "stored_files", type_="check")
    op.create_check_constraint(
        op.f("ck_stored_files_status"), "stored_files",
        "status IN ('pending', 'available', 'failed', 'removal_pending', 'removed')",
    )


def downgrade() -> None:
    # Keep retired references inaccessible when reverting their cleanup metadata.
    op.drop_constraint(op.f("ck_stored_files_status"), "stored_files", type_="check")
    op.execute("UPDATE stored_files SET status = 'failed' WHERE status IN ('removal_pending', 'removed')")
    op.create_check_constraint(
        op.f("ck_stored_files_status"), "stored_files", "status IN ('pending', 'available', 'failed')",
    )
    op.drop_column("stored_files", "removal_error")
    op.drop_column("stored_files", "next_removal_attempt_at")
    op.drop_column("stored_files", "removal_attempt_count")
