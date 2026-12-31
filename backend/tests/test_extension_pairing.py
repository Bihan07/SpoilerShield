import sqlite3
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from fastapi.security import HTTPAuthorizationCredentials

import auth
from main import app
from schemas import SettingsPayload
from services import pairing, storage
from services.pairing_errors import PairingRateLimitedError


def _credentials(value: str) -> HTTPAuthorizationCredentials:
    return HTTPAuthorizationCredentials(scheme="Bearer", credentials=value)


def _exchange(code: str, key: str = "attempts-a"):
    return pairing.exchange_pairing_code(code, key)


def test_pairing_code_is_hashed_single_use_and_credential_is_hashed():
    user_id = uuid4()
    generated = pairing.generate_pairing_code(user_id)

    with sqlite3.connect(pairing_store_path()) as connection:
        code_row = connection.execute(
            "SELECT code_hash FROM extension_pairing_codes"
        ).fetchone()
    assert code_row == (pairing_digest(generated.code),)

    paired = _exchange(generated.code)
    assert paired is not None
    paired_user, extension = paired
    assert paired_user == user_id
    assert auth.get_current_user(_credentials(extension.credential)) == user_id

    with sqlite3.connect(pairing_store_path()) as connection:
        credential_row = connection.execute(
            "SELECT credential_hash FROM extension_devices WHERE device_id = ?",
            (extension.device_id.hex,),
        ).fetchone()
    assert credential_row == (pairing_digest(extension.credential),)
    assert generated.code not in str(code_row)
    assert extension.credential not in str(credential_row)
    assert _exchange(generated.code, "attempts-b") is None


def test_expired_and_invalid_pairing_codes_are_rejected(monkeypatch):
    monkeypatch.setattr(pairing, "PAIRING_CODE_TTL_SECONDS", -1)
    expired = pairing.generate_pairing_code(uuid4())
    assert _exchange(expired.code) is None
    assert _exchange("not-a-valid-code", "attempts-b") is None


def test_pairing_exchange_is_rate_limited(monkeypatch):
    monkeypatch.setattr(pairing, "PAIRING_EXCHANGE_LIMIT", 2)

    assert _exchange("AAAAAAAAAAAAAAAA", "limited-client") is None
    assert _exchange("BBBBBBBBBBBBBBBB", "limited-client") is None
    with pytest.raises(PairingRateLimitedError):
        _exchange("CCCCCCCCCCCCCCCC", "limited-client")


def test_pairing_code_cannot_be_consumed_concurrently_twice():
    generated = pairing.generate_pairing_code(uuid4())
    with ThreadPoolExecutor(max_workers=2) as executor:
        results = list(
            executor.map(
                lambda key: _exchange(generated.code, key),
                ("concurrent-a", "concurrent-b"),
            )
        )

    assert sum(result is not None for result in results) == 1


def test_extension_credentials_are_user_scoped_and_revocable():
    first_user = uuid4()
    second_user = uuid4()
    first_code = pairing.generate_pairing_code(first_user)
    first_code_for_second_install = pairing.generate_pairing_code(first_user)
    second_code = pairing.generate_pairing_code(second_user)
    assert _exchange(first_code.code, "client-first") is None
    first_pairing = _exchange(
        first_code_for_second_install.code,
        "client-first-installation",
    )
    first_pairing_second_install = _exchange(
        pairing.generate_pairing_code(first_user).code,
        "client-first-second-installation",
    )
    second_pairing = _exchange(second_code.code, "client-second")

    assert (
        first_pairing is not None
        and first_pairing_second_install is not None
        and second_pairing is not None
    )
    _, first_extension = first_pairing
    _, first_extension_second_install = first_pairing_second_install
    _, second_extension = second_pairing
    assert auth.get_current_user(_credentials(first_extension.credential)) == first_user
    assert auth.get_current_user(_credentials(second_extension.credential)) == second_user
    assert {
        device["deviceId"]
        for device in pairing.list_extension_devices(first_user)
    } == {
        first_extension.device_id,
        first_extension_second_install.device_id,
    }
    assert pairing.list_extension_devices(second_user)[0]["deviceId"] == (
        second_extension.device_id
    )

    assert pairing.revoke_extension_device(first_user, first_extension.device_id)
    with pytest.raises(HTTPException) as error:
        auth.get_current_user(_credentials(first_extension.credential))
    assert error.value.status_code == 401
    assert auth.get_current_user(_credentials(second_extension.credential)) == second_user


def test_dashboard_pairing_routes_require_dashboard_auth_and_revoke_device(
    monkeypatch,
):
    from auth import get_current_dashboard_user

    user_id = uuid4()
    monkeypatch.setattr(storage, "SETTINGS_FILE", pairing_store_path().with_name("settings.json"))
    app.dependency_overrides[get_current_dashboard_user] = lambda: user_id
    try:
        with TestClient(app) as client:
            code_response = client.post("/extension/pairing-codes")
            assert code_response.status_code == 200
            generated = code_response.json()
            assert len(generated["pairingCode"]) == 16
            assert generated["expiresAt"]

            pair_response = client.post(
                "/extension/pair",
                json={"pairingCode": generated["pairingCode"]},
            )
            assert pair_response.status_code == 200
            paired = pair_response.json()
            credential = paired["credential"]
            assert "user_id" not in paired

            settings_response = client.get(
                "/settings",
                headers={"Authorization": f"Bearer {credential}"},
            )
            assert settings_response.status_code == 200

            device_response = client.get("/extension/devices")
            assert device_response.status_code == 200
            assert device_response.json()[0]["deviceId"] == paired["deviceId"]

            revoke_response = client.delete(
                f"/extension/devices/{paired['deviceId']}"
            )
            assert revoke_response.status_code == 200
            assert revoke_response.json() == {"revoked": True}

            denied_response = client.get(
                "/settings",
                headers={"Authorization": f"Bearer {credential}"},
            )
            assert denied_response.status_code == 401
    finally:
        app.dependency_overrides.pop(get_current_dashboard_user, None)


def test_extension_disconnect_revokes_its_own_credential():
    user_id = uuid4()
    generated = pairing.generate_pairing_code(user_id)
    paired = _exchange(generated.code)
    assert paired is not None
    _, extension = paired

    response = TestClient(app).post(
        "/extension/disconnect",
        headers={"Authorization": f"Bearer {extension.credential}"},
    )

    assert response.status_code == 200
    with pytest.raises(HTTPException) as error:
        auth.get_current_user(_credentials(extension.credential))
    assert error.value.status_code == 401


def pairing_store_path():
    from services import pairing_store

    return pairing_store.PAIRING_DB_FILE


def pairing_digest(value: str) -> str:
    import hashlib

    return hashlib.sha256(value.encode("ascii")).hexdigest()
