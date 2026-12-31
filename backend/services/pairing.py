import base64
import hashlib
import re
import secrets
from dataclasses import dataclass
from datetime import datetime
from typing import Any
from uuid import UUID, uuid4

from services import storage

PAIRING_CODE_TTL_SECONDS = 300
PAIRING_CODE_GENERATION_LIMIT = 5
PAIRING_CODE_GENERATION_WINDOW_SECONDS = 900
PAIRING_EXCHANGE_LIMIT = 10
PAIRING_EXCHANGE_WINDOW_SECONDS = 300
_PAIRING_CODE_PATTERN = re.compile(r"^[A-Z2-7]{16}$")
_EXTENSION_CREDENTIAL_PATTERN = re.compile(
    r"^ssx_([0-9a-f]{32})_([A-Za-z0-9_-]{43})$"
)


@dataclass(frozen=True)
class GeneratedPairingCode:
    code: str
    expires_at: datetime


@dataclass(frozen=True)
class PairedExtension:
    device_id: UUID
    credential: str


def _digest(value: str) -> str:
    return hashlib.sha256(value.encode("ascii")).hexdigest()


def generate_pairing_code(user_id: UUID) -> GeneratedPairingCode:
    code = base64.b32encode(secrets.token_bytes(10)).decode("ascii").rstrip("=")
    expires_at = storage.create_pairing_code(
        user_id=user_id,
        code_hash=_digest(code),
        lifetime_seconds=PAIRING_CODE_TTL_SECONDS,
        rate_limit_key=f"generate:{user_id}",
        rate_limit=PAIRING_CODE_GENERATION_LIMIT,
        rate_window_seconds=PAIRING_CODE_GENERATION_WINDOW_SECONDS,
    )
    return GeneratedPairingCode(code=code, expires_at=expires_at)


def exchange_pairing_code(
    pairing_code: str,
    rate_limit_key: str,
) -> tuple[UUID, PairedExtension] | None:
    normalized_code = pairing_code.upper().replace("-", "").replace(" ", "")
    is_valid_format = _PAIRING_CODE_PATTERN.fullmatch(normalized_code) is not None
    code_hash = _digest(normalized_code) if normalized_code.isascii() else _digest("")

    device_id = uuid4()
    credential = f"ssx_{device_id.hex}_{secrets.token_urlsafe(32)}"
    user_id = storage.consume_pairing_code(
        code_hash=code_hash,
        device_id=device_id,
        credential_hash=_digest(credential),
        rate_limit_key=rate_limit_key,
        rate_limit=PAIRING_EXCHANGE_LIMIT,
        rate_window_seconds=PAIRING_EXCHANGE_WINDOW_SECONDS,
    )
    if user_id is None or not is_valid_format:
        return None
    return user_id, PairedExtension(device_id=device_id, credential=credential)


def authenticate_extension_credential(credential: str) -> UUID | None:
    match = _EXTENSION_CREDENTIAL_PATTERN.fullmatch(credential)
    if match is None:
        return None

    device_id = UUID(hex=match.group(1))
    return storage.authenticate_extension_credential(
        device_id=device_id,
        credential_hash=_digest(credential),
    )


def list_extension_devices(user_id: UUID) -> list[dict[str, Any]]:
    return storage.list_extension_devices(user_id)


def revoke_extension_device(user_id: UUID, device_id: UUID) -> bool:
    return storage.revoke_extension_device(user_id, device_id)


def revoke_extension_credential(user_id: UUID, credential: str) -> bool:
    match = _EXTENSION_CREDENTIAL_PATTERN.fullmatch(credential)
    if match is None:
        return False
    return storage.revoke_extension_device(user_id, UUID(hex=match.group(1)))


def make_pairing_rate_limit_key(client_host: str) -> str:
    return hashlib.sha256(f"spoilershield-pairing:{client_host}".encode()).hexdigest()
