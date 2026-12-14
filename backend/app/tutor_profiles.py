from sqlalchemy import ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.identity import id_type


class TutorProfile(Base):
    __tablename__ = "tutor_profiles"

    id_tutor_profile: Mapped[int] = mapped_column(id_type, primary_key=True)
    tutor_id: Mapped[int] = mapped_column(ForeignKey("users.id_user", ondelete="CASCADE"), unique=True)
    experience_description: Mapped[str] = mapped_column(Text)
    profile_image_id: Mapped[int | None] = mapped_column(ForeignKey("stored_files.id_stored_file"))
    qualifications: Mapped[list["Qualification"]] = relationship(
        cascade="all, delete-orphan", order_by="Qualification.id_qualification",
    )


class Qualification(Base):
    __tablename__ = "qualifications"

    id_qualification: Mapped[int] = mapped_column(id_type, primary_key=True)
    tutor_profile_id: Mapped[int] = mapped_column(
        ForeignKey("tutor_profiles.id_tutor_profile", ondelete="CASCADE"), index=True,
    )
    label: Mapped[str] = mapped_column(Text)
    proof_file_id: Mapped[int | None] = mapped_column(ForeignKey("stored_files.id_stored_file"))
    verification_status: Mapped[str] = mapped_column(Text, default="pending")
