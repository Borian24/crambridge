from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Index, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.identity import id_type


class Notification(Base):
    __tablename__ = "notifications"
    __table_args__ = (
        CheckConstraint(
            "(target_type IS NULL AND target_id IS NULL) OR "
            "(target_type IS NOT NULL AND target_id IS NOT NULL AND target_id > 0)",
            name="target_reference",
        ),
        Index("ix_notifications_recipient_created", "recipient_id", "created_at"),
    )

    id_notification: Mapped[int] = mapped_column(id_type, primary_key=True)
    recipient_id: Mapped[int] = mapped_column(ForeignKey("users.id_user", ondelete="CASCADE"))
    type: Mapped[str] = mapped_column(Text)
    alert_text: Mapped[str] = mapped_column(Text)
    target_type: Mapped[str | None] = mapped_column(Text)
    target_id: Mapped[int | None] = mapped_column(BigInteger)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
