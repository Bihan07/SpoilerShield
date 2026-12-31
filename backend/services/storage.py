import json
import os
import sqlite3
from datetime import datetime
from pathlib import Path
from threading import Lock
from typing import Any
from uuid import UUID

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
from services.pairing_errors import PairingStorageUnavailableError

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


def _get_storage_backend() -> str:
    backend = os.getenv("STORAGE_BACKEND", "").strip().lower()
    app_environment = os.getenv("APP_ENV", "").strip().lower()
    if not backend:
        if app_environment in {"production", "prod"}:
            raise RuntimeError(
                "STORAGE_BACKEND must be explicitly configured in production."
            )
        backend = "sqlite"
    if backend not in {"sqlite", "postgres"}:
        raise RuntimeError(
            "STORAGE_BACKEND must be either 'sqlite' or 'postgres'."
        )
    if app_environment in {"production", "prod"} and backend != "postgres":
        raise RuntimeError(
            "Production deployments must use STORAGE_BACKEND=postgres."
        )
    if backend == "postgres" and not os.getenv("DATABASE_URL", "").strip():
        raise RuntimeError(
            "DATABASE_URL is required when STORAGE_BACKEND=postgres."
        )
    return backend


def initialize_storage() -> None:
    if _get_storage_backend() == "postgres":
        from services import postgres_store

        postgres_store.initialize_schema()
    else:
        from services import pairing_store

        pairing_store.initialize_schema()


def _call_pairing_store(method_name: str, *args: Any, **kwargs: Any) -> Any:
    if _get_storage_backend() == "postgres":
        import psycopg

        from services import postgres_store

        store = postgres_store
        database_error = psycopg.Error
    else:
        from services import pairing_store

        store = pairing_store
        database_error = sqlite3.Error

    try:
        return getattr(store, method_name)(*args, **kwargs)
    except database_error as error:
        raise PairingStorageUnavailableError from error


def create_pairing_code(
    *,
    user_id: UUID,
    code_hash: str,
    lifetime_seconds: int,
    rate_limit_key: str,
    rate_limit: int,
    rate_window_seconds: int,
) -> datetime:
    return _call_pairing_store(
        "create_pairing_code",
        user_id=user_id,
        code_hash=code_hash,
        lifetime_seconds=lifetime_seconds,
        rate_limit_key=rate_limit_key,
        rate_limit=rate_limit,
        rate_window_seconds=rate_window_seconds,
    )


def consume_pairing_code(
    *,
    code_hash: str,
    device_id: UUID,
    credential_hash: str,
    rate_limit_key: str,
    rate_limit: int,
    rate_window_seconds: int,
) -> UUID | None:
    return _call_pairing_store(
        "consume_pairing_code",
        code_hash=code_hash,
        device_id=device_id,
        credential_hash=credential_hash,
        rate_limit_key=rate_limit_key,
        rate_limit=rate_limit,
        rate_window_seconds=rate_window_seconds,
    )


def authenticate_extension_credential(
    *,
    device_id: UUID,
    credential_hash: str,
) -> UUID | None:
    return _call_pairing_store(
        "authenticate_extension_credential",
        device_id=device_id,
        credential_hash=credential_hash,
    )


def list_extension_devices(user_id: UUID) -> list[dict[str, Any]]:
    return _call_pairing_store("list_extension_devices", user_id)


def revoke_extension_device(user_id: UUID, device_id: UUID) -> bool:
    return _call_pairing_store("revoke_extension_device", user_id, device_id)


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


def get_settings(user_id: UUID | None = None) -> SettingsPayload:
    if _get_storage_backend() == "postgres":
        from services import postgres_store

        return postgres_store.get_settings(user_id)

    with _lock:
        raw = _read_json(SETTINGS_FILE)
        if raw is None:
            _write_json(SETTINGS_FILE, DEFAULT_SETTINGS.model_dump(mode="json"))
            return DEFAULT_SETTINGS
        try:
            return SettingsPayload.model_validate(raw)
        except Exception:
            return DEFAULT_SETTINGS


def save_settings(
    payload: SettingsPayload,
    user_id: UUID | None = None,
) -> SettingsPayload:
    if _get_storage_backend() == "postgres":
        from services import postgres_store

        return postgres_store.save_settings(user_id, payload)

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
    user_id: UUID | None = None,
) -> ActivityEntry:
    if _get_storage_backend() == "postgres":
        from services import postgres_store

        return postgres_store.record_activity(
            user_id=user_id,
            text=text,
            content_type=content_type,
            subreddit=subreddit,
            result=result,
            origin=origin,
            reddit_item_id=reddit_item_id,
        )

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
    user_id: UUID | None = None,
) -> list[ActivityEntry]:
    if _get_storage_backend() == "postgres":
        from services import postgres_store

        return postgres_store.get_activity(
            user_id=user_id,
            limit=limit,
            origin=origin,
        )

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
    user_id: UUID | None = None,
) -> tuple[list[ActivityEntry], int | None, bool]:
    if _get_storage_backend() == "postgres":
        from services import postgres_store

        return postgres_store.get_activity_page(
            user_id=user_id,
            limit=limit,
            origin=origin,
            cursor=cursor,
        )

    return activity_store.get_activity_page(
        database_path=ACTIVITY_DB_FILE,
        legacy_file=ACTIVITY_FILE,
        limit=limit,
        origin=origin,
        cursor=cursor,
    )


def get_activity_stats(user_id: UUID | None = None) -> ActivityStatsResponse:
    if _get_storage_backend() == "postgres":
        from services import postgres_store

        return postgres_store.get_stats(user_id)

    return activity_store.get_stats(
        database_path=ACTIVITY_DB_FILE,
        legacy_file=ACTIVITY_FILE,
    )


def initialize_activity_store() -> dict[str, Any]:
    if _get_storage_backend() != "sqlite":
        raise RuntimeError(
            "The activity JSON migration is available only for local SQLite storage."
        )
    return activity_store.initialize_activity_store(
        database_path=ACTIVITY_DB_FILE,
        legacy_file=ACTIVITY_FILE,
    )


def get_activity_migration_report() -> dict[str, Any] | None:
    if _get_storage_backend() != "sqlite":
        raise RuntimeError(
            "Activity migration reports are available only for local SQLite storage."
        )
    activity_store.initialize_activity_store(
        database_path=ACTIVITY_DB_FILE,
        legacy_file=ACTIVITY_FILE,
    )
    return activity_store.get_migration_report(ACTIVITY_DB_FILE)
