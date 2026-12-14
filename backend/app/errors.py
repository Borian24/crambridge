from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel


class FieldError(BaseModel):
    path: str     
    code: str      
    message: str   


class ErrorBody(BaseModel):
    code: str      # e.g. "VALIDATION_ERROR"
    message: str
    fields: list[FieldError] = []


class ErrorResponse(BaseModel):
    error: ErrorBody


VALIDATION_ERROR_RESPONSE = {
    422: {"model": ErrorResponse, "description": "Request body or parameters failed validation"},
}


def field_error(field: str, code: str, message: str) -> JSONResponse:
    body = ErrorResponse(
        error=ErrorBody(
            code="VALIDATION_ERROR",
            message="Request validation failed.",
            fields=[FieldError(path=f"body.{field}", code=code, message=message)],
        )
    )
    return JSONResponse(status_code=422, content=body.model_dump())


async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    fields = [
        FieldError(path=".".join(str(p) for p in e["loc"]), code=e["type"], message=e["msg"])
        for e in exc.errors()
    ]
    body = ErrorResponse(
        error=ErrorBody(code="VALIDATION_ERROR", message="Request validation failed.", fields=fields)
    )
    return JSONResponse(status_code=422, content=body.model_dump())
