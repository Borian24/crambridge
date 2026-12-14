import os
from contextlib import contextmanager
from tempfile import SpooledTemporaryFile
from typing import BinaryIO
from warnings import catch_warnings, simplefilter

from PIL import Image, UnidentifiedImageError
from pypdf import PdfReader
from pypdf.errors import PyPdfError


class UploadValidationError(ValueError):
    field = "file"


def maximum_upload_size() -> int:
    size_limit = int(os.getenv("UPLOAD_MAX_BYTES", "25000000"))
    if size_limit <= 0:
        raise RuntimeError("UPLOAD_MAX_BYTES must be positive.")
    return size_limit


@contextmanager
def validated_upload(data: BinaryIO, media_type: str):
    size_limit = maximum_upload_size()
    with SpooledTemporaryFile(max_size=1024 * 1024) as temp:
        size = 0
        while chunk := data.read(min(1024 * 1024, size_limit - size + 1)):
            size += len(chunk)
            if size > size_limit:
                raise UploadValidationError(f"File must be no larger than {size_limit} bytes.")
            temp.write(chunk)
        temp.seek(0)
        try:
            if media_type == "application/pdf":
                if temp.read(5) != b"%PDF-":
                    raise UploadValidationError("File content does not match PDF.")
                temp.seek(0)
                reader = PdfReader(temp, strict=True)
                if not reader.is_encrypted and len(reader.pages) == 0:
                    raise UploadValidationError("A PDF must contain at least one page.")
            elif media_type in ("image/png", "image/jpeg"):
                expected = "PNG" if media_type == "image/png" else "JPEG"
                with catch_warnings():
                    simplefilter("error", Image.DecompressionBombWarning)
                    with Image.open(temp, formats=[expected]) as image:
                        image.verify()
                    temp.seek(0)
                    with Image.open(temp, formats=[expected]) as image:
                        image.load()
            else:
                raise UploadValidationError("Upload a PDF, PNG or JPEG file.")
        except (
            PyPdfError, Image.DecompressionBombError, Image.DecompressionBombWarning,
            UnidentifiedImageError, OSError, SyntaxError,
        ) as exc:
            raise UploadValidationError("File content is damaged or does not match its media type.") from exc
        temp.seek(0)
        yield temp, size
