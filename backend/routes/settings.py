from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends
from auth import get_current_user
from schemas import SettingsPayload
from services import storage

router = APIRouter(tags=["Settings"])


@router.get("/settings", response_model=SettingsPayload)
def get_settings(
    user_id: Annotated[UUID, Depends(get_current_user)],
) -> SettingsPayload:
    """Return the user's protected shows and viewing progress."""
    return storage.get_settings(user_id=user_id)


@router.post("/settings", response_model=SettingsPayload)
def update_settings(
    payload: SettingsPayload,
    user_id: Annotated[UUID, Depends(get_current_user)],
) -> SettingsPayload:
    """Save the user's protected shows and viewing progress."""
    return storage.save_settings(payload, user_id=user_id)
