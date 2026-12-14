from datetime import UTC, datetime, timedelta
from typing import Protocol
from uuid import uuid4

from sqlalchemy import exists, or_, select

from app.db import SessionLocal
from app.events import provider_event
from app.resources import LearningResource
from app.storage import R2Store, StoredFile
from app.tutor_profiles import Qualification, TutorProfile


class RemovableStore(Protocol):
    def delete(self, key: str) -> None: ...


def cleanup_uploads(
    store: RemovableStore, *, now: datetime | None = None, limit: int = 100,
) -> tuple[int, int]:
    now = now or datetime.now(UTC)
    abandoned_before = now - timedelta(days=1)
    removed = failures = 0
    for _ in range(limit):
        # Reserve the file before deletion so it cannot be attached mid-cleanup.
        with SessionLocal.begin() as db:
            candidates = select(StoredFile).where(
                StoredFile.status != "removed",
                StoredFile.created_at <= abandoned_before,
                StoredFile.record_type.is_(None),
                ~exists().where(TutorProfile.profile_image_id == StoredFile.id_stored_file),
                ~exists().where(Qualification.proof_file_id == StoredFile.id_stored_file),
                ~exists().where(LearningResource.stored_file_id == StoredFile.id_stored_file),
                or_(StoredFile.next_removal_attempt_at.is_(None), StoredFile.next_removal_attempt_at <= now),
            ).order_by(StoredFile.created_at, StoredFile.id_stored_file)
            file = db.scalar(candidates.limit(1).with_for_update(skip_locked=True))
            if file is None:
                break
            file.status = "removal_pending"
            file.removal_attempt_count += 1
            file.next_removal_attempt_at = now + timedelta(hours=1)
        operation_id = uuid4().hex
        error_type = None
        try:
            store.delete(file.object_key)
        except Exception as error:
            error_type = type(error).__name__
            provider_event("storage", "delete_object", "failed", operation_id)
            failures += 1
        else:
            provider_event("storage", "delete_object", "removed", operation_id)
            removed += 1
        with SessionLocal.begin() as db:
            current = db.scalar(select(StoredFile).where(
                StoredFile.id_stored_file == file.id_stored_file,
                StoredFile.removal_attempt_count == file.removal_attempt_count,
            ).with_for_update())
            if current is None:
                continue
            current.removal_error = error_type
            if error_type is None:
                current.status = "removed"
                current.next_removal_attempt_at = None
            else:
                current.next_removal_attempt_at = now + timedelta(hours=min(current.removal_attempt_count, 24))
    return removed, failures


if __name__ == "__main__":
    removed, failures = cleanup_uploads(R2Store())
    print(f"Removed {removed} objects. Queued {failures} retries.")
    raise SystemExit(1 if failures else 0)
