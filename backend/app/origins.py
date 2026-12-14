from starlette.datastructures import Headers
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send
from starlette.websockets import WebSocketClose


class BrowserOrigins:
    def __init__(self, app: ASGIApp, allowed: list[str]):
        self.app = app
        self.allowed = frozenset(allowed)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] in ("http", "websocket"):
            origins = Headers(scope=scope).getlist("origin")
            if origins and (len(origins) != 1 or origins[0] not in self.allowed):
                if scope["type"] == "websocket":
                    response = WebSocketClose(code=1008, reason="Browser origin is not allowed.")
                else:
                    response = JSONResponse({"detail": "Browser origin is not allowed."}, status_code=403)
                await response(scope, receive, send)
                return
        await self.app(scope, receive, send)
