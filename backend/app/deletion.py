from datetime import UTC, datetime, timedelta
from enum import StrEnum

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Text, delete, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.account_actions import is_under_13
from app.db import Base
from app.identity import AccountStatus, AuthSession, ParentLearnerLink, Role, User

ERASURE_PERIOD = timedelta(days=30)  # GDPR: personal data is erased within 30 days of approval


class DeletionStatus(StrEnum):
    PENDING_PARENT = "pending_parent_approval"
    PENDING_FINANCES = "pending_financial_resolution"
    APPROVED = "approved"


class DeletionRequest(Base):
    __tablename__ = "account_deletion_requests"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending_parent_approval', 'pending_financial_resolution', 'approved')", name="status",
        ),
    )

    # one row per user so repeating the request never creates a second erasure job.
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id_user", ondelete="CASCADE"), primary_key=True)
    status: Mapped[str] = mapped_column(Text)
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    approved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    erasure_due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


NEXT_STEPS = {
    DeletionStatus.PENDING_PARENT: (
        "A parent must approve deleting an account of a learner under 13.",
        "Ask your parent to approve the request in their Crambridge settings.",
    ),
    DeletionStatus.PENDING_FINANCES: (
        "You still have unsettled lessons, payments or payouts.",
        "Finish or cancel them, then request deletion again.",
    ),
    DeletionStatus.APPROVED: (
        "Your account is closed and you have been signed out.",
        "Your personal data will be erased by the erasure deadline.",
    ),
}


def has_unsettled_finances(db: Session, user: User) -> bool:
    # TODO(<payments ticket>): unsettled escrowed lessons, payments or tutor payouts.
    return False


def needs_parent_approval(user: User) -> bool:
    return user.role == Role.LEARNER and is_under_13(user.birth_date)


def approve(db: Session, user: User, request: DeletionRequest) -> None:
    now = datetime.now(UTC)
    request.status = DeletionStatus.APPROVED
    request.approved_at = now
    request.erasure_due_at = now + ERASURE_PERIOD
    user.status = AccountStatus.DELETION_REQUESTED
    user.deletion_requested_at = request.requested_at
    # revoke every session so the account loses access immediately.
    db.execute(delete(AuthSession).where(AuthSession.user_id == user.id_user))


def request_deletion(db: Session, user: User) -> DeletionRequest:
    request = db.get(DeletionRequest, user.id_user)
    if request is None:
        request = DeletionRequest(user_id=user.id_user, requested_at=datetime.now(UTC))
        db.add(request)
    if has_unsettled_finances(db, user):
        request.status = DeletionStatus.PENDING_FINANCES
    elif needs_parent_approval(user):
        request.status = DeletionStatus.PENDING_PARENT
    else:
        approve(db, user, request)
    db.flush()
    return request


def children_awaiting_deletion(db: Session, parent: User):
    return db.execute(
        select(User.id_user, User.name)
        .join(ParentLearnerLink, ParentLearnerLink.learner_id == User.id_user)
        .join(DeletionRequest, DeletionRequest.user_id == User.id_user)
        .where(
            ParentLearnerLink.parent_id == parent.id_user,
            ParentLearnerLink.verified_at.is_not(None),
            DeletionRequest.status == DeletionStatus.PENDING_PARENT,
        )
        .order_by(User.name)
    )


def approve_child_deletion(db: Session, parent: User, learner_id: int) -> DeletionRequest | None:
    learner = db.scalar(
        select(User)
        .join(ParentLearnerLink, ParentLearnerLink.learner_id == User.id_user)
        .where(
            User.id_user == learner_id,
            ParentLearnerLink.parent_id == parent.id_user,
            ParentLearnerLink.verified_at.is_not(None),
        )
    )
    request = db.get(DeletionRequest, learner_id) if learner else None
    if request is None or request.status != DeletionStatus.PENDING_PARENT:
        return None
    approve(db, learner, request)
    db.flush()
    return request