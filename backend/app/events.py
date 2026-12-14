import json
import logging
from contextvars import ContextVar
from datetime import UTC, datetime
from uuid import uuid4

from fastapi import Request
from fastapi.responses import JSONResponse

logger = logging.getLogger("uvicorn.error.crambridge")
request_id = ContextVar("request_id", default=None)


def event(name: str, outcome: str, **fields: str | int) -> None:
    record = {
        "time": datetime.now(UTC).isoformat(),
        "event": name,
        "outcome": outcome,
        "request_id": request_id.get(),
        **fields,
    }
    logger.info("%s", json.dumps(record))


def provider_event(provider: str, operation: str, outcome: str, operation_id: str) -> None:
    event("provider_operation", outcome, provider=provider, operation=operation, operation_id=operation_id)


async def identify_request(request: Request, call_next):
    identifier = uuid4().hex
    context = request_id.set(identifier)
    try:
        try:
            response = await call_next(request)
        except Exception as error:
            event("request_failed", "error", status=500, error_type=type(error).__name__)
            response = JSONResponse({"detail": "An unexpected error occurred."}, status_code=500)
        else:
            if response.status_code >= 400:
                status = response.status_code
                label = {401: "access_denied", 403: "access_denied", 422: "validation_failed"}.get(
                    status, "request_failed"
                )
                route = request.scope.get("route")
                event(label, "rejected", status=status, route=getattr(route, "path", "unmatched"))
        response.headers["X-Request-ID"] = identifier
        return response
    finally:
        request_id.reset(context)
