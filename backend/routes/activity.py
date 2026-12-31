from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from auth import get_current_user
from schemas import ActivityOrigin, ActivityResponse, ActivityStatsResponse
from services import storage

router = APIRouter(tags=["Activity"])


@router.get("/activity", response_model=ActivityResponse)
def get_activity(
    user_id: Annotated[UUID, Depends(get_current_user)],
    limit: int = Query(default=20, ge=1, le=50, description="Max recent items to return"),
    origin: Annotated[ActivityOrigin | None, Query()] = None,
    cursor: Annotated[int | None, Query(ge=1)] = None,
) -> ActivityResponse:
    """Return a page of spoiler detection activity (newest first)."""
    entries, next_cursor, has_more = storage.get_activity_page(
        limit=limit,
        origin=origin,
        cursor=cursor,
        user_id=user_id,
    )
    return ActivityResponse(
        activity=entries,
        total=len(entries),
        nextCursor=next_cursor,
        hasMore=has_more,
    )


@router.get("/stats", response_model=ActivityStatsResponse)
def get_activity_stats(
    user_id: Annotated[UUID, Depends(get_current_user)],
) -> ActivityStatsResponse:
    """Return persistent lifetime counts for uniquely identified Reddit items."""
    return storage.get_activity_stats(user_id=user_id)
