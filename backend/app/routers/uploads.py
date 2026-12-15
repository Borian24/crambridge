from tempfile import SpooledTemporaryFile

from fastapi import Request
from pydantic import BaseModel, PositiveInt
from starlette.concurrency import run_in_threadpool

from app.errors import field_error
from app.storage import store_upload
from app.upload_validation import UploadValidationError, maximum_upload_size


class UploadReference(BaseModel):
    id: PositiveInt
    file_name: str
    size_bytes: PositiveInt


async def stage_upload(request: Request, uploader_id: int, name: str, content_type: str):
    limit = maximum_upload_size()
    size = 0
    with SpooledTemporaryFile(max_size=1024 * 1024) as source:
        async for chunk in request.stream():
            size += len(chunk)
            if size > limit:
                return field_error("file", "file_too_large", f"File must be no larger than {limit} bytes.")
            source.write(chunk)
        source.seek(0)
        try:
            file = await run_in_threadpool(
                store_upload, uploader_id=uploader_id, file_name=name, media_type=content_type, data=source,
            )
        except UploadValidationError as exc:
            return field_error("file", "invalid_file", str(exc))
        except ValueError:
            return field_error("file", "invalid_filename", "Provide a valid file name.")
    return UploadReference(id=file.id_stored_file, file_name=file.file_name, size_bytes=file.size_bytes)
