"""Health check endpoint."""

from fastapi import APIRouter

router = APIRouter(tags=["health"])


@router.get("/health")
def health_check() -> dict[str, str]:
    """Return service liveness indicator."""
    return {"status": "ok", "service": "docvault-ai"}
