from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from auth import get_current_dashboard_user, get_current_user
from schemas import (
    ExtensionDeviceResponse,
    PairExtensionRequest,
    PairExtensionResponse,
    PairingCodeResponse,
)
from services import pairing
from services.pairing_errors import (
    PairingRateLimitedError,
    PairingStorageUnavailableError,
)

router = APIRouter(prefix="/extension", tags=["Extension pairing"])
_bearer_scheme = HTTPBearer(auto_error=False)


def _rate_limited(retry_after_seconds: int) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        detail="Too many pairing attempts. Please try again later.",
        headers={"Retry-After": str(retry_after_seconds)},
    )


def _pairing_unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Pairing service temporarily unavailable.",
    )


@router.post("/pairing-codes", response_model=PairingCodeResponse)
def create_pairing_code(
    user_id: Annotated[UUID, Depends(get_current_dashboard_user)],
) -> PairingCodeResponse:
    try:
        generated = pairing.generate_pairing_code(user_id)
    except PairingRateLimitedError:
        raise _rate_limited(pairing.PAIRING_CODE_GENERATION_WINDOW_SECONDS) from None
    except PairingStorageUnavailableError:
        raise _pairing_unavailable() from None
    return PairingCodeResponse(
        pairingCode=generated.code,
        expiresAt=generated.expires_at,
    )


@router.post("/pair", response_model=PairExtensionResponse)
def pair_extension(
    payload: PairExtensionRequest,
    request: Request,
) -> PairExtensionResponse:
    client_host = request.client.host if request.client else "unknown"
    rate_limit_key = pairing.make_pairing_rate_limit_key(client_host)
    try:
        paired = pairing.exchange_pairing_code(
            payload.pairingCode,
            rate_limit_key,
        )
    except PairingRateLimitedError:
        raise _rate_limited(pairing.PAIRING_EXCHANGE_WINDOW_SECONDS) from None
    except PairingStorageUnavailableError:
        raise _pairing_unavailable() from None

    if paired is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired pairing code.",
        )
    _, extension = paired
    return PairExtensionResponse(
        deviceId=extension.device_id,
        credential=extension.credential,
    )


@router.get("/devices", response_model=list[ExtensionDeviceResponse])
def list_paired_extensions(
    user_id: Annotated[UUID, Depends(get_current_dashboard_user)],
) -> list[ExtensionDeviceResponse]:
    try:
        devices = pairing.list_extension_devices(user_id)
    except PairingStorageUnavailableError:
        raise _pairing_unavailable() from None
    return [ExtensionDeviceResponse.model_validate(device) for device in devices]


@router.post("/disconnect")
def disconnect_extension(
    user_id: Annotated[UUID, Depends(get_current_user)],
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(_bearer_scheme),
    ],
) -> dict[str, bool]:
    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing bearer token.",
        )
    try:
        revoked = pairing.revoke_extension_credential(
            user_id,
            credentials.credentials,
        )
    except PairingStorageUnavailableError:
        raise _pairing_unavailable() from None
    if not revoked:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or revoked extension credential.",
        )
    return {"revoked": True}


@router.delete("/devices/{device_id}")
def revoke_paired_extension(
    device_id: UUID,
    user_id: Annotated[UUID, Depends(get_current_dashboard_user)],
) -> dict[str, bool]:
    try:
        revoked = pairing.revoke_extension_device(user_id, device_id)
    except PairingStorageUnavailableError:
        raise _pairing_unavailable() from None
    if not revoked:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Extension device not found.",
        )
    return {"revoked": True}
