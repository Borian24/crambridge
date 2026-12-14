from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, PositiveInt
from sqlalchemy import func, select, update

from app.access import ActiveUser, Database
from app.availability import AvailabilitySlot
from app.identity import Role, User
from app.notifications import Notification
from app.offers import TutoringOffer
from app.tutor_profiles import TutorProfile

router = APIRouter(prefix="/notifications", tags=["notifications"])


class NotificationItem(BaseModel):
    id: PositiveInt
    type: str
    alert_text: str
    created_at: datetime
    is_read: bool


class Inbox(BaseModel):
    items: list[NotificationItem]
    unread_count: int


class OpenResult(BaseModel):
    destination: str | None
    message: str | None = None


@router.get("", response_model=Inbox)
def inbox(db: Database, user: ActiveUser, limit: Annotated[int, Query(ge=1, le=50)] = 25):
    owned = Notification.recipient_id == user.id_user
    rows = db.scalars(select(Notification).where(owned).order_by(
        Notification.created_at.desc(), Notification.id_notification.desc(),
    ).limit(limit))
    count = db.scalar(select(func.count()).select_from(Notification).where(owned, Notification.read_at.is_(None)))
    return Inbox(items=[NotificationItem(
        id=item.id_notification, type=item.type, alert_text=item.alert_text,
        created_at=item.created_at, is_read=item.read_at is not None,
    ) for item in rows], unread_count=count)


def destination(db: Database, user: User, item: Notification) -> str | None:
    if user.role != Role.TUTOR or item.target_id is None:
        return None
    if item.target_type == "tutor_profile":
        profile = db.get(TutorProfile, item.target_id)
        if profile and profile.tutor_id == user.id_user:
            return "/tutor/profile"
    if item.target_type == "availability":
        slot = db.get(AvailabilitySlot, item.target_id)
        if slot and slot.tutor_id == user.id_user and slot.status != "removed":
            return "/tutor/schedule"
    if item.target_type == "tutoring_offer":
        offer = db.get(TutoringOffer, item.target_id)
        if offer and offer.tutor_id == user.id_user and offer.visibility_status == "draft":
            return f"/tutor/offers/{offer.id_tutoring_offer}"
    return None


@router.post("/read-all", status_code=204)
def read_all(db: Database, user: ActiveUser):
    db.execute(update(Notification).where(
        Notification.recipient_id == user.id_user, Notification.read_at.is_(None),
    ).values(read_at=datetime.now(UTC)))


@router.post("/{item_id}/read", response_model=OpenResult)
def read_notification(item_id: PositiveInt, db: Database, user: ActiveUser):
    item = db.scalar(select(Notification).where(
        Notification.id_notification == item_id, Notification.recipient_id == user.id_user,
    ).with_for_update())
    if item is None:
        raise HTTPException(404, "Notification not found.")
    if item.read_at is None:
        item.read_at = datetime.now(UTC)
    path = destination(db, user, item)
    return OpenResult(destination=path, message=None if path else "This notification’s destination is no longer available.")
