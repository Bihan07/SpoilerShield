from fastapi import APIRouter, Query

from schemas import ActivityResponse
from services import storage

router = APIRouter(tags=["Activity"])


@router.get("/activity", response_model=ActivityResponse)
def get_activity(
    limit: int = Query(default=20, ge=1, le=50, description="Max recent items to return"),
) -> ActivityResponse:
    """Return recent spoiler detection activity (newest first)."""
    entries = storage.get_activity(limit=limit)
    return ActivityResponse(activity=entries, total=len(entries))
