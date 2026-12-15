from datetime import UTC, datetime, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import AwareDatetime, BaseModel, Field, PositiveInt
from sqlalchemy import select

from app.access import Database, Tutor
from app.availability import AvailabilitySlot
from app.errors import VALIDATION_ERROR_RESPONSE, field_error
from app.identity import AccountStatus, Role, User

router = APIRouter(prefix="/tutors", tags=["availability"], responses=VALIDATION_ERROR_RESPONSE)


class Interval(BaseModel):
    starts_at: AwareDatetime
    ends_at: AwareDatetime


class Slot(Interval):
    id: PositiveInt
    status: Literal["free", "reserved", "booked"]


class SlotBatch(BaseModel):
    windows: Annotated[list[Interval], Field(min_length=2, max_length=12)]


def slot_response(slot: AvailabilitySlot) -> Slot:
    return Slot(
        id=slot.id_availability_slot, starts_at=slot.starts_at.astimezone(UTC),
        ends_at=slot.ends_at.astimezone(UTC), status=slot.status,
    )


@router.get("/me/availability", response_model=list[Slot])
def own_availability(db: Database, tutor: Tutor):
    rows = db.scalars(select(AvailabilitySlot).where(
        AvailabilitySlot.tutor_id == tutor.id_user, AvailabilitySlot.status != "removed",
    ).order_by(AvailabilitySlot.starts_at))
    return [slot_response(row) for row in rows]


@router.get("/{tutor_id}/availability", response_model=list[Slot])
def free_availability(
    db: Database,
    tutor_id: PositiveInt,
    starts_from: Annotated[AwareDatetime | None, Query()] = None,
    until: Annotated[AwareDatetime | None, Query()] = None,
):
    start = max(starts_from or datetime.now(UTC), datetime.now(UTC))
    end = until or start + timedelta(days=30)
    if end <= start or end - start > timedelta(days=90):
        raise HTTPException(422, "Choose an availability period up to 90 days.")
    rows = db.scalars(select(AvailabilitySlot).join(User, User.id_user == AvailabilitySlot.tutor_id).where(
        AvailabilitySlot.tutor_id == tutor_id, AvailabilitySlot.status == "free",
        AvailabilitySlot.starts_at >= start, AvailabilitySlot.ends_at <= end,
        User.role == Role.TUTOR, User.status == AccountStatus.ACTIVE, User.email_verified_at.is_not(None),
    ).order_by(AvailabilitySlot.starts_at))
    return [slot_response(row) for row in rows]


def own_free_slot(db: Database, tutor: Tutor, slot_id: int) -> AvailabilitySlot:
    slot = db.scalar(select(AvailabilitySlot).where(
        AvailabilitySlot.id_availability_slot == slot_id,
        AvailabilitySlot.tutor_id == tutor.id_user,
        AvailabilitySlot.status != "removed",
    ).with_for_update())
    if slot is None:
        raise HTTPException(404, "This availability window was not found.")
    if slot.status != "free":
        raise HTTPException(409, "Reserved and booked windows cannot be edited.")
    return slot


def save_interval(payload: Interval, db: Database, tutor: Tutor, slot_id: int | None):
    if payload.ends_at <= payload.starts_at:
        return field_error("ends_at", "invalid_interval", "End time must be after start time.")
    # Serialize overlapping edits for one tutor, including concurrent creates.
    db.scalar(select(User.id_user).where(User.id_user == tutor.id_user).with_for_update())
    slot = own_free_slot(db, tutor, slot_id) if slot_id is not None else AvailabilitySlot(tutor_id=tutor.id_user)
    conflicts = select(AvailabilitySlot.id_availability_slot).where(
        AvailabilitySlot.tutor_id == tutor.id_user,
        AvailabilitySlot.status != "removed",
        AvailabilitySlot.starts_at < payload.ends_at,
        AvailabilitySlot.ends_at > payload.starts_at,
    )
    if slot_id is not None:
        conflicts = conflicts.where(AvailabilitySlot.id_availability_slot != slot_id)
    if db.scalar(conflicts.limit(1)) is not None:
        raise HTTPException(409, "This window overlaps with existing availability.")
    slot.starts_at, slot.ends_at = payload.starts_at, payload.ends_at
    db.add(slot)
    db.flush()
    return slot_response(slot)


@router.post("/me/availability", status_code=201, response_model=Slot)
def create_slot(payload: Interval, db: Database, tutor: Tutor):
    return save_interval(payload, db, tutor, None)


@router.post("/me/availability/batch", status_code=201, response_model=list[Slot])
def create_slots(payload: SlotBatch, db: Database, tutor: Tutor):
    if any(window.ends_at <= window.starts_at for window in payload.windows):
        return field_error("ends_at", "invalid_interval", "End time must be after start time.")
    # One transaction keeps the series unchanged if any occurrence conflicts.
    return [save_interval(window, db, tutor, None) for window in payload.windows]


@router.put("/me/availability/{slot_id}", response_model=Slot)
def edit_slot(slot_id: PositiveInt, payload: Interval, db: Database, tutor: Tutor):
    return save_interval(payload, db, tutor, slot_id)


@router.delete("/me/availability/{slot_id}", status_code=204)
def remove_slot(slot_id: PositiveInt, db: Database, tutor: Tutor):
    slot = own_free_slot(db, tutor, slot_id)
    slot.status = "removed"
    slot.removed_at = datetime.now(UTC)
