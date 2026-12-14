from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import BigInteger, CheckConstraint, Column, ForeignKey, Numeric, Table, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.identity import id_type
from app.offers import Subject

resource_subjects = Table(
    "learning_resource_subjects", Base.metadata,
    Column("learning_resource_id", BigInteger, ForeignKey("learning_resources.id_learning_resource", ondelete="CASCADE"), primary_key=True),
    Column("subject_id", BigInteger, ForeignKey("subjects.id_subject"), primary_key=True),
)


class LearningResource(Base):
    __tablename__ = "learning_resources"
    __table_args__ = (
        CheckConstraint("access_type IN ('free', 'paid')", name="access_type"),
        CheckConstraint("base_amount >= 0 AND (access_type = 'paid' OR base_amount = 0)", name="base_amount"),
    )

    id_learning_resource: Mapped[int] = mapped_column(id_type, primary_key=True)
    tutor_id: Mapped[int] = mapped_column(ForeignKey("users.id_user"), index=True)
    stored_file_id: Mapped[int | None] = mapped_column(ForeignKey("stored_files.id_stored_file"), unique=True)
    education_level_id: Mapped[int | None] = mapped_column(ForeignKey("education_levels.id_education_level"))
    title: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text)
    access_type: Mapped[str] = mapped_column(Text)
    base_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    visibility_status: Mapped[str] = mapped_column(Text, default="draft")
    subjects: Mapped[list[Subject]] = relationship(secondary=resource_subjects, order_by=Subject.id_subject)


def resource_prices(base_amount: Decimal, access_type: str) -> tuple[Decimal, Decimal, Decimal]:
    """Return the base, markup and buyer total in PLN at grosz precision."""
    penny = Decimal("0.01")
    base = Decimal("0.00") if access_type == "free" else base_amount.quantize(penny, rounding=ROUND_HALF_UP)
    markup = (base * Decimal("0.10")).quantize(penny, rounding=ROUND_HALF_UP)
    return base, markup, base + markup
