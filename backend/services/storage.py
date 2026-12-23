import json
from pathlib import Path
from threading import Lock
from typing import Any
from uuid import uuid4

from schemas import (
    ActivityEntry,
    AnalyzeResponse,
    ContentType,
    ProtectedShow,
    SettingsPayload,
)

STATE_DIR = Path(__file__).resolve().parent.parent / "state"
SETTINGS_FILE = STATE_DIR / "settings.json"
ACTIVITY_FILE = STATE_DIR / "activity.json"
MAX_ACTIVITY_ITEMS = 50
PREVIEW_LENGTH = 120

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


def _make_preview(text: str) -> str:
    collapsed = " ".join(text.split())
    if len(collapsed) <= PREVIEW_LENGTH:
        return collapsed
    return f"{collapsed[:PREVIEW_LENGTH].rstrip()}..."


def record_activity(
    *,
    text: str,
    content_type: ContentType,
    subreddit: str | None,
    result: AnalyzeResponse,
) -> ActivityEntry:
    entry = ActivityEntry(
        id=str(uuid4()),
        show=result.show,
        classification=result.classification,
        reason=result.reason,
        confidence=result.confidence,
        contentType=content_type,
        subreddit=subreddit,
        textPreview=_make_preview(text),
        source=result.source,
    )

    with _lock:
        raw = _read_json(ACTIVITY_FILE)
        items = raw if isinstance(raw, list) else []
        items.insert(0, entry.model_dump(mode="json"))
        items = items[:MAX_ACTIVITY_ITEMS]
        _write_json(ACTIVITY_FILE, items)

    return entry


def get_activity(limit: int = 20) -> list[ActivityEntry]:
    safe_limit = max(1, min(limit, MAX_ACTIVITY_ITEMS))
    with _lock:
        raw = _read_json(ACTIVITY_FILE)
        if not isinstance(raw, list):
            return []
        entries: list[ActivityEntry] = []
        for item in raw[:safe_limit]:
            try:
                entries.append(ActivityEntry.model_validate(item))
            except Exception:
                continue
        return entries
