from io import BytesIO
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from PIL import Image
from pypdf import PdfWriter
from sqlalchemy import delete, select

from app.db import SessionLocal
from app.cleanup_uploads import cleanup_uploads
from app.identity import Role, User
from app.storage import StoredFile, store_upload
from app.upload_validation import UploadValidationError


class MemoryStore:
    def __init__(self):
        self.objects = {}

    def put(self, key, data, media_type, size):
        self.objects[key] = (data.read(), media_type, size)


class InterruptedStore:
    def put(self, key, data, media_type, size):
        data.read(10)
        raise OSError("interrupted upload")


@pytest.fixture
def uploader():
    with SessionLocal.begin() as db:
        user = User(name="Storage test", email=f"storage-{uuid4().hex}@example.com", role=Role.TUTOR)
        db.add(user)
        db.flush()
    try:
        yield user.id_user
    finally:
        with SessionLocal.begin() as db:
            db.execute(delete(StoredFile).where(StoredFile.uploader_id == user.id_user))
            db.execute(delete(User).where(User.id_user == user.id_user))


def pdf():
    data = BytesIO()
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    writer.write(data)
    return data.getvalue()


def test_upload_stores_unique_objects_and_metadata(uploader):
    store = MemoryStore()
    source = pdf()
    entries = [
        store_upload(
            uploader_id=uploader, file_name="Notes.pdf", media_type="application/pdf",
            data=BytesIO(source), association=("learning_resource", 12), store=store,
        )
        for _ in range(2)
    ]
    assert entries[0].object_key != entries[1].object_key
    assert all(value == (source, "application/pdf", len(source)) for value in store.objects.values())
    with SessionLocal() as db:
        records = db.scalars(select(StoredFile).where(StoredFile.uploader_id == uploader)).all()
    assert len(records) == 2
    assert all(record.status == "available" and record.record_id == 12 for record in records)


def test_interrupted_upload_never_becomes_available(uploader):
    with pytest.raises(OSError, match="interrupted upload"):
        store_upload(
            uploader_id=uploader, file_name="Notes.pdf", media_type="application/pdf",
            data=BytesIO(pdf()), store=InterruptedStore(),
        )
    with SessionLocal() as db:
        record = db.scalars(select(StoredFile).where(StoredFile.uploader_id == uploader)).one()
    assert record.status == "failed"
    assert record.uploaded_at is None


@pytest.mark.parametrize(("image_format", "media_type"), [("PNG", "image/png"), ("JPEG", "image/jpeg")])
def test_upload_checks_media_and_inclusive_length(monkeypatch, uploader, image_format, media_type):
    store = MemoryStore()
    within_limit = BytesIO()
    Image.new("RGB", (4, 4), "white").save(within_limit, format=image_format)
    source = within_limit.getvalue()
    monkeypatch.setenv("UPLOAD_MAX_BYTES", str(len(source)))
    accepted = store_upload(
        uploader_id=uploader, file_name="image", media_type=media_type, data=BytesIO(source), store=store,
    )
    assert accepted.size_bytes == len(source)
    for data, declared_type in [
        (source + b"x", media_type), (source, "application/pdf"), (b"renamed archive", media_type),
    ]:
        with pytest.raises(UploadValidationError):
            store_upload(
                uploader_id=uploader, file_name="image", media_type=declared_type, data=BytesIO(data), store=store,
            )
    assert list(store.objects) == [accepted.object_key]


def test_cleanup_retries_failed_deletions_and_retains_attached_files(uploader):
    class Deletions:
        def __init__(self):
            self.attempted = []

        def delete(self, key):
            self.attempted.append(key)
            if key == "retry-object" and self.attempted.count(key) == 1:
                raise OSError("Temporary storage problem")

    now = datetime.now(UTC)
    with SessionLocal.begin() as db:
        for key, status, attachment in [
            ("abandoned-object", "pending", None),
            ("retry-object", "available", None),
            ("retained-object", "available", ("tutor_profile", 1)),
        ]:
            record_type, record_id = attachment or (None, None)
            db.add(StoredFile(
                uploader_id=uploader, object_key=key, file_name="test.png", media_type="image/png",
                size_bytes=10, status=status, record_type=record_type, record_id=record_id,
                created_at=now - timedelta(days=2),
            ))
    store = Deletions()
    assert cleanup_uploads(store, now=now) == (1, 1)
    with SessionLocal() as db:
        states = {row.object_key: row.status for row in db.scalars(
            select(StoredFile).where(StoredFile.uploader_id == uploader)
        )}
    assert states == {
        "abandoned-object": "removed", "retry-object": "removal_pending", "retained-object": "available",
    }
    assert cleanup_uploads(store, now=now) == (0, 0)
    assert cleanup_uploads(store, now=now + timedelta(hours=1)) == (1, 0)
    assert cleanup_uploads(store, now=now + timedelta(hours=2)) == (0, 0)
    assert store.attempted == ["abandoned-object", "retry-object", "retry-object"]
