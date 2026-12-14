from decimal import Decimal

from sqlalchemy import BigInteger, CheckConstraint, Column, ForeignKey, Numeric, Table, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.identity import id_type


class Subject(Base):
    __tablename__ = "subjects"
    id_subject: Mapped[int] = mapped_column(id_type, primary_key=True)
    name: Mapped[str] = mapped_column(Text, unique=True)


class EducationLevel(Base):
    __tablename__ = "education_levels"
    id_education_level: Mapped[int] = mapped_column(id_type, primary_key=True)
    name: Mapped[str] = mapped_column(Text, unique=True)


offer_subjects = Table(
    "tutoring_offer_subjects", Base.metadata,
    Column("tutoring_offer_id", BigInteger, ForeignKey("tutoring_offers.id_tutoring_offer", ondelete="CASCADE"), primary_key=True),
    Column("subject_id", BigInteger, ForeignKey("subjects.id_subject"), primary_key=True),
)


class TutoringOffer(Base):
    __tablename__ = "tutoring_offers"
    __table_args__ = (
        CheckConstraint("hourly_price_amount >= 0", name="nonnegative_price"),
        CheckConstraint("lesson_format IN ('online', 'in_person', 'hybrid')", name="lesson_format"),
        CheckConstraint("visibility_status IN ('draft', 'published', 'hidden')", name="visibility_status"),
    )

    id_tutoring_offer: Mapped[int] = mapped_column(id_type, primary_key=True)
    tutor_id: Mapped[int] = mapped_column(ForeignKey("users.id_user"), index=True)
    education_level_id: Mapped[int | None] = mapped_column(ForeignKey("education_levels.id_education_level"))
    title: Mapped[str] = mapped_column(Text)
    description: Mapped[str] = mapped_column(Text)
    lesson_format: Mapped[str | None] = mapped_column(Text)
    hourly_price_amount: Mapped[Decimal | None] = mapped_column(Numeric(12, 2))
    lesson_conditions: Mapped[str] = mapped_column(Text)
    visibility_status: Mapped[str] = mapped_column(Text, default="draft")
    subjects: Mapped[list[Subject]] = relationship(secondary=offer_subjects, order_by=Subject.id_subject)
