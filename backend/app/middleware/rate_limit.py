"""In-process rate limiting for authentication and general API traffic.

Suitable for a single instance; a shared store (Redis) is required for multiple
workers. Documented in the README.
"""
from __future__ import annotations

import time
from collections import defaultdict, deque

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.config import settings
from app.core.logging import request_id_ctx

WINDOW_SECONDS = 60
MAX_TRACKED_CLIENTS = 10_000

# The strict auth bucket exists to slow credential guessing. Session reads such
# as /auth/me and /auth/sessions happen on every app load and use the normal
# API bucket instead, so browsing never trips the login limit.
AUTH_SENSITIVE_PREFIXES = (
    "/api/v1/auth/login",
    "/api/v1/auth/register",
    "/api/v1/auth/forgot-password",
    "/api/v1/auth/reset-password",
)


class RateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app) -> None:  # type: ignore[no-untyped-def]
        super().__init__(app)
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def _client_key(self, request: Request) -> str:
        forwarded = request.headers.get("x-forwarded-for")
        ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "unknown")
        return ip or "unknown"

    async def dispatch(self, request: Request, call_next):  # type: ignore[no-untyped-def]
        path = request.url.path
        if (
            not settings.RATE_LIMIT_ENABLED
            or request.method == "OPTIONS"
            or not path.startswith("/api")
            or path.startswith("/api/v1/health")
        ):
            return await call_next(request)

        is_auth = any(path.startswith(prefix) for prefix in AUTH_SENSITIVE_PREFIXES)
        bucket = "auth" if is_auth else "api"
        limit = settings.AUTH_RATE_LIMIT_PER_MINUTE if is_auth else settings.API_RATE_LIMIT_PER_MINUTE
        key = f"{bucket}:{self._client_key(request)}"
        now = time.monotonic()
        window = self._hits[key]
        while window and now - window[0] > WINDOW_SECONDS:
            window.popleft()

        if len(window) >= limit:
            retry_after = max(1, int(WINDOW_SECONDS - (now - window[0])))
            return JSONResponse(
                status_code=429,
                headers={"Retry-After": str(retry_after)},
                content={
                    "error": {
                        "code": "rate_limited",
                        "message": "Too many requests. Please wait a moment and try again.",
                        "details": [],
                    },
                    "request_id": request_id_ctx.get(),
                },
            )

        window.append(now)
        if len(self._hits) > MAX_TRACKED_CLIENTS:  # pragma: no cover - defensive cleanup
            for stale_key in [k for k, v in self._hits.items() if not v]:
                self._hits.pop(stale_key, None)
        response = await call_next(request)
        remaining = max(0, limit - len(window))
        response.headers["X-RateLimit-Limit"] = str(limit)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        return response
