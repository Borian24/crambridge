from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.identity import id_type


class AvailabilitySlot(Base):
    __tablename__ = "availability_slots"
    __table_args__ = (
        CheckConstraint("starts_at < ends_at", name="positive_duration"),
        CheckConstraint("status IN ('free', 'reserved', 'booked', 'removed')", name="status"),
        Index("ix_availability_slots_tutor_start", "tutor_id", "starts_at"),
    )

    id_availability_slot: Mapped[int] = mapped_column(id_type, primary_key=True)
    tutor_id: Mapped[int] = mapped_column(ForeignKey("users.id_user"))
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[str] = mapped_column(Text, default="free")
    removed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
