from fastapi import APIRouter

from schemas import SettingsPayload
from services import storage

router = APIRouter(tags=["Settings"])


@router.get("/settings", response_model=SettingsPayload)
def get_settings() -> SettingsPayload:
    """Return the user's protected shows and viewing progress."""
    return storage.get_settings()


@router.post("/settings", response_model=SettingsPayload)
def update_settings(payload: SettingsPayload) -> SettingsPayload:
    """Save the user's protected shows and viewing progress."""
    return storage.save_settings(payload)
