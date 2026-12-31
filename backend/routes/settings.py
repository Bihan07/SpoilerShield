from fastapi import APIRouter, Depends

from auth import get_current_user
from schemas import SettingsPayload
from services import storage

router = APIRouter(
    tags=["Settings"],
    dependencies=[Depends(get_current_user)],
)


@router.get("/settings", response_model=SettingsPayload)
def get_settings() -> SettingsPayload:
    """Return the user's protected shows and viewing progress."""
    return storage.get_settings()


@router.post("/settings", response_model=SettingsPayload)
def update_settings(payload: SettingsPayload) -> SettingsPayload:
    """Save the user's protected shows and viewing progress."""
    return storage.save_settings(payload)
