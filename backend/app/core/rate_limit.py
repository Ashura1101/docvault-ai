"""Thread-safe in-memory sliding-window rate limiter for FastAPI endpoints."""

from collections import defaultdict, deque
import math
from threading import Lock
import time

from fastapi import HTTPException, Request, status

from app.core.config import get_settings


class RateLimiter:
    """Sliding-window rate limiter usable as a FastAPI dependency."""

    def __init__(self, requests_per_minute: int, scope: str) -> None:
        self.requests_per_minute = requests_per_minute
        self.scope = scope
        self._window_seconds = 60.0
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def reset(self) -> None:
        """Clear all recorded hits (intended for automated tests)."""
        with self._lock:
            self._hits.clear()

    def _client_identifier(self, request: Request) -> str:
        forwarded_for = request.headers.get("x-forwarded-for")
        if forwarded_for:
            client_ip = forwarded_for.split(",")[0].strip()
        elif request.client and request.client.host:
            client_ip = request.client.host
        else:
            client_ip = "unknown"

        auth_header = request.headers.get("authorization", "")
        token_hint = auth_header[-16:] if auth_header.startswith("Bearer ") else "anon"
        return f"{self.scope}:{client_ip}:{token_hint}"

    def __call__(self, request: Request) -> None:
        settings = get_settings()
        if not settings.rate_limit_enabled:
            return

        now = time.monotonic()
        cutoff = now - self._window_seconds
        key = self._client_identifier(request)

        with self._lock:
            timestamps = self._hits[key]
            while timestamps and timestamps[0] <= cutoff:
                timestamps.popleft()

            if len(timestamps) >= self.requests_per_minute:
                retry_after = max(1, math.ceil(self._window_seconds - (now - timestamps[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Rate limit exceeded. Please wait before retrying.",
                    headers={"Retry-After": str(retry_after)},
                )

            timestamps.append(now)


_settings = get_settings()
auth_rate_limiter = RateLimiter(
    requests_per_minute=_settings.rate_limit_auth_per_minute,
    scope="auth",
)
extract_rate_limiter = RateLimiter(
    requests_per_minute=_settings.rate_limit_extract_per_minute,
    scope="extract",
)
chat_rate_limiter = RateLimiter(
    requests_per_minute=_settings.rate_limit_chat_per_minute,
    scope="chat",
)
