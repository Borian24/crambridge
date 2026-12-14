"""Store account action tokens and parental approval."""

import sqlalchemy as sa
from alembic import op

revision = "2edabb028d05"
down_revision = "0e122a0d4c19"
branch_labels = None
depends_on = None

id_type = sa.BigInteger().with_variant(sa.Integer(), "sqlite")


def upgrade() -> None:
    op.create_table(
        "account_tokens",
        sa.Column("id_account_token", id_type, primary_key=True),
        sa.Column("user_id", id_type, sa.ForeignKey("users.id_user", ondelete="CASCADE"), nullable=False),
        sa.Column("purpose", sa.Text(), nullable=False),
        sa.Column("token_digest", sa.Text(), unique=True, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("consumed_at", sa.DateTime(timezone=True)),
    )
    op.create_index("ix_account_tokens_user_id", "account_tokens", ["user_id"])
    op.create_table(
        "parent_learner_links",
        sa.Column("learner_id", id_type, sa.ForeignKey("users.id_user", ondelete="CASCADE"), primary_key=True),
        sa.Column("parent_email", sa.Text(), nullable=False),
        sa.Column("parent_id", id_type, sa.ForeignKey("users.id_user", ondelete="SET NULL")),
        sa.Column("verified_at", sa.DateTime(timezone=True)),
    )
    op.create_index("ix_parent_learner_links_parent_email", "parent_learner_links", ["parent_email"])


def downgrade() -> None:
    op.drop_table("parent_learner_links")
    op.drop_table("account_tokens")
