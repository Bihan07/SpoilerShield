import json
from pathlib import Path
from threading import Lock
from typing import Any

from schemas import (
    ActivityOrigin,
    ActivityEntry,
    ActivityStatsResponse,
    AnalysisOrigin,
    AnalyzeResponse,
    ContentType,
    ProtectedShow,
    SettingsPayload,
)
from services import activity_store

STATE_DIR = Path(__file__).resolve().parent.parent / "state"
SETTINGS_FILE = STATE_DIR / "settings.json"
ACTIVITY_FILE = STATE_DIR / "activity.json"
ACTIVITY_DB_FILE = STATE_DIR / "activity.sqlite3"

DEFAULT_SETTINGS = SettingsPayload(
    protectedShows=[
        ProtectedShow(show="Stranger Things", season=3, episode=5),
    ]
)

_lock = Lock()


def _ensure_state_dir() -> None:
    STATE_DIR.mkdir(parents=True, exist_ok=True)


def _read_json(path: Path) -> Any:
    if not path.exists():
        return None
    with path.open("r", encoding="utf-8") as file:
        return json.load(file)


def _write_json(path: Path, data: Any) -> None:
    _ensure_state_dir()
    temp_path = path.with_suffix(".tmp")
    with temp_path.open("w", encoding="utf-8") as file:
        json.dump(data, file, indent=2)
    temp_path.replace(path)


def get_settings() -> SettingsPayload:
    with _lock:
        raw = _read_json(SETTINGS_FILE)
        if raw is None:
            _write_json(SETTINGS_FILE, DEFAULT_SETTINGS.model_dump(mode="json"))
            return DEFAULT_SETTINGS
        try:
            return SettingsPayload.model_validate(raw)
        except Exception:
            return DEFAULT_SETTINGS


def save_settings(payload: SettingsPayload) -> SettingsPayload:
    with _lock:
        _write_json(SETTINGS_FILE, payload.model_dump(mode="json"))
        return payload


def record_activity(
    *,
    text: str,
    content_type: ContentType,
    subreddit: str | None,
    result: AnalyzeResponse,
    origin: AnalysisOrigin = "detection_lab",
    reddit_item_id: str | None = None,
) -> ActivityEntry:
    return activity_store.record_activity(
        database_path=ACTIVITY_DB_FILE,
        legacy_file=ACTIVITY_FILE,
        text=text,
        content_type=content_type,
        subreddit=subreddit,
        result=result,
        origin=origin,
        reddit_item_id=reddit_item_id,
    )


def get_activity(
    limit: int = 20,
    origin: ActivityOrigin | None = None,
) -> list[ActivityEntry]:
    return activity_store.get_activity(
        database_path=ACTIVITY_DB_FILE,
        legacy_file=ACTIVITY_FILE,
        limit=limit,
        origin=origin,
    )


def get_activity_page(
    limit: int = 20,
    origin: ActivityOrigin | None = None,
    cursor: int | None = None,
) -> tuple[list[ActivityEntry], int | None, bool]:
    return activity_store.get_activity_page(
        database_path=ACTIVITY_DB_FILE,
        legacy_file=ACTIVITY_FILE,
        limit=limit,
        origin=origin,
        cursor=cursor,
    )


def get_activity_stats() -> ActivityStatsResponse:
    return activity_store.get_stats(
        database_path=ACTIVITY_DB_FILE,
        legacy_file=ACTIVITY_FILE,
    )


def initialize_activity_store() -> dict[str, Any]:
    return activity_store.initialize_activity_store(
        database_path=ACTIVITY_DB_FILE,
        legacy_file=ACTIVITY_FILE,
    )


def get_activity_migration_report() -> dict[str, Any] | None:
    activity_store.initialize_activity_store(
        database_path=ACTIVITY_DB_FILE,
        legacy_file=ACTIVITY_FILE,
    )
    return activity_store.get_migration_report(ACTIVITY_DB_FILE)
