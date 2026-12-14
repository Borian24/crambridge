from datetime import date, datetime
from enum import StrEnum

from pwdlib import PasswordHash
from sqlalchemy import BigInteger, CheckConstraint, Date, DateTime, ForeignKey, Integer, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


class Role(StrEnum):
    LEARNER = "learner"
    PARENT = "parent"
    TUTOR = "tutor"
    MODERATOR = "moderator"


class AccountStatus(StrEnum):
    PENDING_EMAIL = "pending_email_verification"
    AWAITING_PARENT = "awaiting_parent_link"
    ACTIVE = "active"
    SUSPENDED = "suspended"
    DELETION_REQUESTED = "deletion_requested"
    DELETED = "deleted"


id_type = BigInteger().with_variant(Integer, "sqlite")
password_hash = PasswordHash.recommended()


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "role IN ('learner', 'parent', 'tutor', 'moderator')", name="role"
        ),
        CheckConstraint(
            "status IN ('pending_email_verification', 'awaiting_parent_link', "
            "'active', 'suspended', 'deletion_requested', 'deleted')",
            name="status",
        ),
        CheckConstraint("email = lower(trim(email))", name="normalized_email"),
    )

    id_user: Mapped[int] = mapped_column(id_type, primary_key=True)
    name: Mapped[str] = mapped_column(Text)
    email: Mapped[str] = mapped_column(Text, unique=True)
    password_hash: Mapped[str | None] = mapped_column(Text)
    role: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, default=AccountStatus.PENDING_EMAIL)
    birth_date: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deletion_requested_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class UserLibrary(Base):
    __tablename__ = "user_libraries"

    id_user_library: Mapped[int] = mapped_column(id_type, primary_key=True)
    learner_id: Mapped[int] = mapped_column(
        ForeignKey("users.id_user", ondelete="CASCADE"), unique=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AccountToken(Base):
    __tablename__ = "account_tokens"

    id_account_token: Mapped[int] = mapped_column(id_type, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id_user", ondelete="CASCADE"), index=True)
    purpose: Mapped[str] = mapped_column(Text)
    token_digest: Mapped[str] = mapped_column(Text, unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ParentLearnerLink(Base):
    __tablename__ = "parent_learner_links"

    learner_id: Mapped[int] = mapped_column(ForeignKey("users.id_user", ondelete="CASCADE"), primary_key=True)
    parent_email: Mapped[str] = mapped_column(Text, index=True)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("users.id_user", ondelete="SET NULL"))
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AuthSession(Base):
    __tablename__ = "auth_sessions"

    id_session: Mapped[str] = mapped_column(Text, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id_user", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
