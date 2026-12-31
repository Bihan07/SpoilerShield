import hmac
import sqlite3
import time
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from services.pairing_errors import PairingRateLimitedError

STATE_DIR = Path(__file__).resolve().parent.parent / "state"
PAIRING_DB_FILE = STATE_DIR / "extension_pairing.sqlite3"

_SCHEMA_STATEMENTS = (
    """
    CREATE TABLE IF NOT EXISTS extension_pairing_codes (
        code_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at REAL NOT NULL,
        expires_at REAL NOT NULL,
        consumed_at REAL
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_pairing_codes_user_created
        ON extension_pairing_codes (user_id, created_at DESC)
    """,
    """
    CREATE TABLE IF NOT EXISTS extension_devices (
        device_id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        credential_hash TEXT NOT NULL UNIQUE,
        created_at REAL NOT NULL,
        last_used_at REAL,
        revoked_at REAL
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS idx_extension_devices_user_created
        ON extension_devices (user_id, created_at DESC)
    """,
    """
    CREATE TABLE IF NOT EXISTS pairing_rate_limits (
        rate_limit_key TEXT PRIMARY KEY,
        window_started_at REAL NOT NULL,
        request_count INTEGER NOT NULL
    )
    """,
)


def _connect() -> sqlite3.Connection:
    PAIRING_DB_FILE.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(PAIRING_DB_FILE, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA busy_timeout = 10000")
    return connection


def initialize_schema() -> None:
    with closing(_connect()) as connection:
        for statement in _SCHEMA_STATEMENTS:
            connection.execute(statement)
        connection.commit()


def _datetime_from_timestamp(value: float | None) -> datetime | None:
    if value is None:
        return None
    return datetime.fromtimestamp(value, timezone.utc)


def _record_rate_limit(
    connection: sqlite3.Connection,
    rate_limit_key: str,
    rate_limit: int,
    rate_window_seconds: int,
    now: float,
) -> bool:
    connection.execute(
        "DELETE FROM pairing_rate_limits WHERE window_started_at < ?",
        (now - 86400,),
    )
    row = connection.execute(
        """
        SELECT window_started_at, request_count
        FROM pairing_rate_limits
        WHERE rate_limit_key = ?
        """,
        (rate_limit_key,),
    ).fetchone()
    if row is None or now - row["window_started_at"] >= rate_window_seconds:
        connection.execute(
            """
            INSERT INTO pairing_rate_limits (
                rate_limit_key, window_started_at, request_count
            ) VALUES (?, ?, 1)
            ON CONFLICT (rate_limit_key) DO UPDATE SET
                window_started_at = excluded.window_started_at,
                request_count = 1
            """,
            (rate_limit_key, now),
        )
        return True

    request_count = min(row["request_count"] + 1, rate_limit + 1)
    connection.execute(
        """
        UPDATE pairing_rate_limits
        SET request_count = ?
        WHERE rate_limit_key = ?
        """,
        (request_count, rate_limit_key),
    )
    return request_count <= rate_limit


def create_pairing_code(
    *,
    user_id: UUID,
    code_hash: str,
    lifetime_seconds: int,
    rate_limit_key: str,
    rate_limit: int,
    rate_window_seconds: int,
) -> datetime:
    now = time.time()
    with closing(_connect()) as connection:
        connection.execute("BEGIN IMMEDIATE")
        allowed = _record_rate_limit(
            connection,
            rate_limit_key,
            rate_limit,
            rate_window_seconds,
            now,
        )
        if allowed:
            connection.execute(
                """
                UPDATE extension_pairing_codes
                SET consumed_at = ?
                WHERE user_id = ? AND consumed_at IS NULL
                """,
                (now, str(user_id)),
            )
            connection.execute(
                "DELETE FROM extension_pairing_codes WHERE expires_at <= ?",
                (now,),
            )
            expires_at = now + lifetime_seconds
            connection.execute(
                """
                INSERT INTO extension_pairing_codes (
                    code_hash, user_id, created_at, expires_at
                ) VALUES (?, ?, ?, ?)
                """,
                (code_hash, str(user_id), now, expires_at),
            )
        connection.commit()

    if not allowed:
        raise PairingRateLimitedError
    return datetime.fromtimestamp(expires_at, timezone.utc)


def consume_pairing_code(
    *,
    code_hash: str,
    device_id: UUID,
    credential_hash: str,
    rate_limit_key: str,
    rate_limit: int,
    rate_window_seconds: int,
) -> UUID | None:
    now = time.time()
    with closing(_connect()) as connection:
        connection.execute("BEGIN IMMEDIATE")
        allowed = _record_rate_limit(
            connection,
            rate_limit_key,
            rate_limit,
            rate_window_seconds,
            now,
        )
        user_id = None
        if allowed:
            connection.execute(
                "DELETE FROM extension_pairing_codes WHERE expires_at <= ?",
                (now,),
            )
            row = connection.execute(
                """
                UPDATE extension_pairing_codes
                SET consumed_at = ?
                WHERE code_hash = ?
                    AND consumed_at IS NULL
                    AND expires_at > ?
                RETURNING user_id
                """,
                (now, code_hash, now),
            ).fetchone()
            if row is not None:
                connection.execute(
                    """
                    INSERT INTO extension_devices (
                        device_id, user_id, credential_hash, created_at
                    ) VALUES (?, ?, ?, ?)
                    """,
                    (device_id.hex, row["user_id"], credential_hash, now),
                )
                user_id = UUID(row["user_id"])

        connection.commit()

    if not allowed:
        raise PairingRateLimitedError
    return user_id


def authenticate_extension_credential(
    *,
    device_id: UUID,
    credential_hash: str,
) -> UUID | None:
    with closing(_connect()) as connection:
        row = connection.execute(
            """
            SELECT user_id, credential_hash
            FROM extension_devices
            WHERE device_id = ? AND revoked_at IS NULL
            """,
            (device_id.hex,),
        ).fetchone()
        if row is None or not hmac.compare_digest(
            row["credential_hash"], credential_hash
        ):
            return None

        cursor = connection.execute(
            """
            UPDATE extension_devices
            SET last_used_at = ?
            WHERE device_id = ? AND revoked_at IS NULL
            """,
            (time.time(), device_id.hex),
        )
        if cursor.rowcount != 1:
            return None
        connection.commit()
        return UUID(row["user_id"])


def list_extension_devices(user_id: UUID) -> list[dict]:
    with closing(_connect()) as connection:
        rows = connection.execute(
            """
            SELECT device_id, created_at, last_used_at, revoked_at
            FROM extension_devices
            WHERE user_id = ?
            ORDER BY created_at DESC
            """,
            (str(user_id),),
        ).fetchall()
    return [
        {
            "deviceId": UUID(hex=row["device_id"]),
            "createdAt": _datetime_from_timestamp(row["created_at"]),
            "lastUsedAt": _datetime_from_timestamp(row["last_used_at"]),
            "revokedAt": _datetime_from_timestamp(row["revoked_at"]),
        }
        for row in rows
    ]


def revoke_extension_device(user_id: UUID, device_id: UUID) -> bool:
    now = time.time()
    with closing(_connect()) as connection:
        cursor = connection.execute(
            """
            UPDATE extension_devices
            SET revoked_at = ?
            WHERE user_id = ? AND device_id = ? AND revoked_at IS NULL
            """,
            (now, str(user_id), device_id.hex),
        )
        connection.commit()
        return cursor.rowcount == 1
