from fastapi import APIRouter, Query

from schemas import ActivityOrigin, ActivityResponse, ActivityStatsResponse
from services import storage

router = APIRouter(tags=["Activity"])


@router.get("/activity", response_model=ActivityResponse)
def get_activity(
    limit: int = Query(default=20, ge=1, le=50, description="Max recent items to return"),
    origin: ActivityOrigin | None = Query(default=None),
) -> ActivityResponse:
    """Return recent spoiler detection activity (newest first)."""
    entries = storage.get_activity(limit=limit, origin=origin)
    return ActivityResponse(activity=entries, total=len(entries))


@router.get("/stats", response_model=ActivityStatsResponse)
def get_activity_stats() -> ActivityStatsResponse:
    """Return persistent lifetime counts for uniquely identified Reddit items."""
    return storage.get_activity_stats()
