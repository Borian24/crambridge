import os
from datetime import UTC, datetime
from typing import BinaryIO, Literal, Protocol
from uuid import uuid4

import boto3
from botocore.config import Config
from fastapi import HTTPException
from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Integer, Text, func, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.db import Base, SessionLocal
from app.events import provider_event
from app.identity import id_type
from app.upload_validation import validated_upload


class StoredFile(Base):
    __tablename__ = "stored_files"
    __table_args__ = (
        CheckConstraint("status IN ('pending', 'available', 'failed', 'removal_pending', 'removed')", name="status"),
        CheckConstraint("size_bytes > 0", name="positive_size"),
        CheckConstraint(
            "(record_type IS NULL AND record_id IS NULL) OR "
            "(record_type IS NOT NULL AND record_id IS NOT NULL AND record_id > 0)",
            name="record_reference",
        ),
    )

    id_stored_file: Mapped[int] = mapped_column(id_type, primary_key=True)
    uploader_id: Mapped[int] = mapped_column(ForeignKey("users.id_user"), index=True)
    record_type: Mapped[str | None] = mapped_column(Text)
    record_id: Mapped[int | None] = mapped_column(BigInteger)
    object_key: Mapped[str] = mapped_column(Text, unique=True)
    file_name: Mapped[str] = mapped_column(Text)
    media_type: Mapped[str] = mapped_column(Text)
    size_bytes: Mapped[int] = mapped_column(BigInteger)
    status: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    uploaded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    removal_attempt_count: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    next_removal_attempt_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    removal_error: Mapped[str | None] = mapped_column(Text)


class ObjectStore(Protocol):
    def put(self, key: str, data: BinaryIO, media_type: str, size: int) -> None: ...


class R2Store:
    def __init__(self) -> None:
        self.bucket = os.environ["R2_BUCKET"]
        account = os.environ["R2_ACCOUNT_ID"]
        self.client = boto3.client(
            "s3",
            endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
            region_name="auto",
            aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
            aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
            config=Config(
                signature_version="s3v4",
                request_checksum_calculation="when_required",
                response_checksum_validation="when_required",
                connect_timeout=5,
                read_timeout=60,
            ),
        )

    def put(self, key: str, data: BinaryIO, media_type: str, size: int) -> None:
        self.client.put_object(
            Bucket=self.bucket, Key=key, Body=data, ContentType=media_type, ContentLength=size,
        )

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)


def store_upload(
    *, uploader_id: int, file_name: str, media_type: str, data: BinaryIO,
    association: tuple[str, int] | None = None, store: ObjectStore | None = None,
) -> StoredFile:
    """Persist an authorized upload and expose it only after the object write succeeds."""
    file_name = file_name.replace("\\", "/").rsplit("/", 1)[-1].strip()
    if not file_name or len(file_name) > 255 or any(ord(char) < 32 for char in file_name):
        raise ValueError("Provide a valid file name.")
    with validated_upload(data, media_type) as (source, size):
        operation_id = uuid4().hex
        provider_name = "r2" if store is None else "substitute"
        record_type, record_id = association or (None, None)
        file = StoredFile(
            uploader_id=uploader_id, record_type=record_type, record_id=record_id,
            object_key=uuid4().hex, file_name=file_name, media_type=media_type,
            size_bytes=size, status="pending",
        )
        with SessionLocal.begin() as db:
            db.add(file)
        try:
            provider = store if store is not None else R2Store()
            provider.put(file.object_key, source, media_type, size)
        except Exception:
            provider_event(provider_name, "upload_object", "failed", operation_id)
            with SessionLocal.begin() as db:
                file.status = "failed"
                db.add(file)
            raise
        provider_event(provider_name, "upload_object", "stored", operation_id)
        with SessionLocal.begin() as db:
            file.status = "available"
            file.uploaded_at = datetime.now(UTC)
            db.add(file)
        return file


def bind_file(
    db: Session, uploader_id: int, prior_id: int | None, requested_id: int | None,
    record_type: Literal["tutor_profile", "qualification", "learning_resource"], record_id: int,
) -> None:
    if prior_id == requested_id:
        return
    if prior_id is not None:
        previous = db.get(StoredFile, prior_id)
        previous.record_type = None
        previous.record_id = None
    if requested_id is None:
        return
    file = db.scalar(select(StoredFile).where(
        StoredFile.id_stored_file == requested_id,
        StoredFile.uploader_id == uploader_id,
        StoredFile.status == "available",
    ).with_for_update())
    if file is None or file.record_type is not None:
        raise HTTPException(422, "Select an available file from your own uploads.")
    if record_type == "tutor_profile" and not file.media_type.startswith("image/"):
        raise HTTPException(422, "The profile image must be PNG or JPEG.")
    file.record_type = record_type
    file.record_id = record_id
    db.flush()


def owned_file(db: Session, file_id: int | None, owner_id: int) -> StoredFile | None:
    if file_id is None:
        return None
    return db.scalar(select(StoredFile).where(
        StoredFile.id_stored_file == file_id, StoredFile.uploader_id == owner_id,
    ))


def owned_file_name(db: Session, file_id: int | None, owner_id: int) -> str | None:
    file = owned_file(db, file_id, owner_id)
    return file.file_name if file else None
