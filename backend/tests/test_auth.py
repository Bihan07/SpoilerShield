import importlib
import time
from uuid import UUID, uuid4

import dotenv
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from fastapi.security import HTTPAuthorizationCredentials
from jwt import PyJWKClient
from jwt.exceptions import PyJWKClientConnectionError

import auth
from routes import settings as settings_route
from schemas import SettingsPayload


@pytest.fixture
def api_client(monkeypatch):
    monkeypatch.setattr(dotenv, "load_dotenv", lambda: None)
    app = importlib.import_module("main").app
    return TestClient(app)


@pytest.fixture
def signing_keys():
    private_key = ec.generate_private_key(ec.SECP256R1())
    other_private_key = ec.generate_private_key(ec.SECP256R1())
    return private_key, other_private_key


def _jwk_set(private_key, key_id):
    public_key = private_key.public_key()
    jwk = jwt.algorithms.ECAlgorithm.to_jwk(public_key, as_dict=True)
    jwk.update({"kid": key_id, "use": "sig", "alg": "ES256"})
    return {"keys": [jwk]}


@pytest.fixture
def configure_jwks(monkeypatch):
    def configure(responses):
        response_iter = iter(responses)
        fetch_count = 0

        def fetch_data(_client):
            nonlocal fetch_count
            fetch_count += 1
            response = next(response_iter)
            if isinstance(response, Exception):
                raise response
            return response

        auth._get_jwks_client.cache_clear()
        monkeypatch.setenv("SUPABASE_URL", "https://project.example")
        monkeypatch.setattr(PyJWKClient, "fetch_data", fetch_data)
        return lambda: fetch_count

    yield configure
    auth._get_jwks_client.cache_clear()


def _token(
    private_key,
    key_id="test-key",
    subject=None,
    **claim_overrides,
):
    now = int(time.time())
    claims = {
        "iss": "https://project.example/auth/v1",
        "aud": "authenticated",
        "exp": now + 300,
        "sub": str(subject or uuid4()),
        "role": "authenticated",
    }
    claims.update(claim_overrides)
    headers = {"kid": key_id} if key_id is not None else {}
    return jwt.encode(claims, private_key, algorithm="ES256", headers=headers)


def _credentials(token):
    return HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)


def test_valid_es256_token_returns_verified_user_uuid(
    signing_keys, configure_jwks
):
    private_key, _ = signing_keys
    expected_user = uuid4()
    configure_jwks([_jwk_set(private_key, "test-key")])
    token = _token(private_key, subject=expected_user)

    assert auth.get_current_user(_credentials(token)) == expected_user


def test_jwks_cache_refreshes_after_its_bounded_lifetime(
    signing_keys, configure_jwks
):
    private_key, _ = signing_keys
    fetch_count = configure_jwks(
        [_jwk_set(private_key, "test-key"), _jwk_set(private_key, "test-key")]
    )
    token = _token(private_key)
    auth.get_current_user(_credentials(token))

    client = auth._get_jwks_client(
        "https://project.example/auth/v1/.well-known/jwks.json"
    )
    assert client.jwk_set_cache.lifespan == auth.JWKS_CACHE_SECONDS
    cached = client.jwk_set_cache.jwk_set_with_timestamp
    cached.timestamp -= auth.JWKS_CACHE_SECONDS + 1

    assert auth.get_current_user(_credentials(token))
    assert fetch_count() == 2


def test_token_supplied_key_urls_are_not_used(signing_keys, configure_jwks):
    private_key, _ = signing_keys
    configure_jwks([_jwk_set(private_key, "test-key")])
    token = jwt.encode(
        {
            "iss": "https://project.example/auth/v1",
            "aud": "authenticated",
            "exp": int(time.time()) + 300,
            "sub": str(uuid4()),
        },
        private_key,
        algorithm="ES256",
        headers={
            "kid": "test-key",
            "jku": "https://attacker.example/jwks.json",
            "x5u": "https://attacker.example/certificate",
        },
    )

    assert isinstance(auth.get_current_user(_credentials(token)), UUID)


def test_invalid_signature_is_rejected(signing_keys, configure_jwks):
    private_key, other_private_key = signing_keys
    configure_jwks([_jwk_set(private_key, "test-key")])
    token = _token(other_private_key)

    with pytest.raises(auth.HTTPException) as error:
        auth.get_current_user(_credentials(token))

    assert error.value.status_code == 401


@pytest.mark.parametrize(
    "claims",
    [
        {"exp": int(time.time()) - 1},
        {"iss": "https://other.example/auth/v1"},
        {"aud": "other"},
        {"sub": "not-a-uuid"},
    ],
    ids=["expired", "wrong-issuer", "wrong-audience", "invalid-subject"],
)
def test_invalid_required_claim_is_rejected(
    signing_keys, configure_jwks, claims
):
    private_key, _ = signing_keys
    configure_jwks([_jwk_set(private_key, "test-key")])
    token = _token(private_key, **claims)

    with pytest.raises(auth.HTTPException) as error:
        auth.get_current_user(_credentials(token))

    assert error.value.status_code == 401


@pytest.mark.parametrize("missing_claim", ["iss", "aud", "exp", "sub"])
def test_missing_required_claim_is_rejected(
    signing_keys, configure_jwks, missing_claim
):
    private_key, _ = signing_keys
    configure_jwks([_jwk_set(private_key, "test-key")])
    claims = {
        "iss": "https://project.example/auth/v1",
        "aud": "authenticated",
        "exp": int(time.time()) + 300,
        "sub": str(uuid4()),
    }
    del claims[missing_claim]
    token = jwt.encode(claims, private_key, algorithm="ES256", headers={"kid": "test-key"})

    with pytest.raises(auth.HTTPException) as error:
        auth.get_current_user(_credentials(token))

    assert error.value.status_code == 401


def test_non_es256_algorithm_is_rejected(signing_keys, configure_jwks):
    configure_jwks([])
    token = jwt.encode(
        {"sub": str(uuid4())},
        "not-a-trusted-key-that-is-long-enough-for-hs256",
        algorithm="HS256",
        headers={"kid": "test-key"},
    )

    with pytest.raises(auth.HTTPException) as error:
        auth.get_current_user(_credentials(token))

    assert error.value.status_code == 401


def test_unknown_key_id_refreshes_jwks_then_is_rejected(
    signing_keys, configure_jwks
):
    private_key, _ = signing_keys
    fetch_count = configure_jwks(
        [_jwk_set(private_key, "known-key"), _jwk_set(private_key, "known-key")]
    )
    token = _token(private_key, key_id="unknown-key")

    with pytest.raises(auth.HTTPException) as error:
        auth.get_current_user(_credentials(token))

    assert error.value.status_code == 401
    assert fetch_count() == 2


def test_new_key_is_found_after_jwks_rotation(signing_keys, configure_jwks):
    old_private_key, new_private_key = signing_keys
    configure_jwks(
        [
            _jwk_set(old_private_key, "old-key"),
            _jwk_set(new_private_key, "new-key"),
        ]
    )
    token = _token(new_private_key, key_id="new-key")

    assert isinstance(auth.get_current_user(_credentials(token)), UUID)


def test_jwks_outage_returns_service_unavailable(
    signing_keys, configure_jwks
):
    private_key, _ = signing_keys
    configure_jwks([PyJWKClientConnectionError("network unavailable")])
    token = _token(private_key)

    with pytest.raises(auth.HTTPException) as error:
        auth.get_current_user(_credentials(token))

    assert error.value.status_code == 503
    assert error.value.detail == "Authentication service temporarily unavailable"


@pytest.mark.parametrize(
    "authorization",
    [None, "Basic abc", "Bearer", "Bearer "],
    ids=["missing", "wrong-scheme", "missing-token", "empty-token"],
)
def test_missing_or_malformed_bearer_header_returns_401(authorization):
    app = FastAPI()

    @app.get("/protected")
    def protected(user_id=Depends(auth.get_current_user)):
        return {"user_id": str(user_id)}

    headers = {}
    if authorization is not None:
        headers["Authorization"] = authorization

    response = TestClient(app).get("/protected", headers=headers)

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid or missing bearer token"


def test_malformed_bearer_token_returns_401(configure_jwks):
    configure_jwks([])

    with pytest.raises(auth.HTTPException) as error:
        auth.get_current_user(_credentials("not-a-jwt"))

    assert error.value.status_code == 401


def test_missing_kid_is_rejected_without_fetching_jwks(
    signing_keys, configure_jwks
):
    private_key, _ = signing_keys
    fetch_count = configure_jwks([])
    token = _token(private_key, key_id=None)

    with pytest.raises(auth.HTTPException) as error:
        auth.get_current_user(_credentials(token))

    assert error.value.status_code == 401
    assert fetch_count() == 0


def test_non_string_subject_is_rejected(signing_keys, configure_jwks):
    private_key, _ = signing_keys
    configure_jwks([_jwk_set(private_key, "test-key")])
    token = _token(private_key, sub={"id": str(uuid4())})

    with pytest.raises(auth.HTTPException) as error:
        auth.get_current_user(_credentials(token))

    assert error.value.status_code == 401


@pytest.mark.parametrize(
    "jwks",
    [
        [],
        {"keys": [None]},
        {"keys": "not-a-list"},
        {"keys": []},
        {"keys": [{"kty": "EC", "crv": "invalid", "kid": "bad"}]},
    ],
    ids=[
        "not-an-object",
        "null-key-entry",
        "keys-not-a-list",
        "empty-keys",
        "unusable-key",
    ],
)
def test_malformed_jwks_returns_generic_service_unavailable(
    signing_keys, configure_jwks, jwks
):
    private_key, _ = signing_keys
    configure_jwks([jwks])
    token = _token(private_key)

    with pytest.raises(auth.HTTPException) as error:
        auth.get_current_user(_credentials(token))

    assert error.value.status_code == 503
    assert error.value.detail == "Authentication service temporarily unavailable"


@pytest.mark.parametrize(
    "metadata",
    [
        {"alg": "ES384"},
        {"use": "enc"},
        {"use": None},
    ],
    ids=["wrong-algorithm", "encryption-only-key", "missing-use"],
)
def test_incompatible_jwk_metadata_is_rejected(
    signing_keys, configure_jwks, metadata
):
    private_key, _ = signing_keys
    jwks = _jwk_set(private_key, "test-key")
    jwks["keys"][0].update(metadata)
    configure_jwks([jwks])
    token = _token(private_key)

    with pytest.raises(auth.HTTPException) as error:
        auth.get_current_user(_credentials(token))

    assert error.value.status_code == 503
    assert error.value.detail == "Authentication service temporarily unavailable"


def test_missing_jwk_algorithm_uses_pinned_es256_algorithm(
    signing_keys, configure_jwks
):
    private_key, _ = signing_keys
    jwks = _jwk_set(private_key, "test-key")
    del jwks["keys"][0]["alg"]
    configure_jwks([jwks])
    token = _token(private_key)

    assert isinstance(auth.get_current_user(_credentials(token)), UUID)


def test_invalid_supabase_url_returns_generic_service_unavailable(
    signing_keys, configure_jwks, monkeypatch
):
    private_key, _ = signing_keys
    configure_jwks([])
    monkeypatch.setenv("SUPABASE_URL", "http://not-local.example")
    token = _token(private_key)

    with pytest.raises(auth.HTTPException) as error:
        auth.get_current_user(_credentials(token))

    assert error.value.status_code == 503
    assert error.value.detail == "Authentication service temporarily unavailable"


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("GET", "/settings", None),
        ("POST", "/settings", {"protectedShows": []}),
        ("POST", "/analyze", {"text": "A test.", "show": "Example"}),
        (
            "POST",
            "/analyze/batch",
            {"items": [{"id": "one", "text": "A test.", "show": "Example"}]},
        ),
        ("GET", "/activity", None),
        ("GET", "/stats", None),
    ],
)
def test_protected_api_routes_reject_missing_bearer_token(
    api_client, method, path, body
):
    request_options = {"json": body} if body is not None else {}

    response = api_client.request(method, path, **request_options)

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid or missing bearer token"


def test_health_route_remains_public(api_client):
    response = api_client.get("/health")

    assert response.status_code == 200


def test_cors_preflight_allows_authorization_header(api_client):
    response = api_client.options(
        "/settings",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        },
    )

    assert response.status_code == 200
    assert "authorization" in response.headers["access-control-allow-headers"].lower()


@pytest.mark.parametrize("token_kind", ["invalid-signature", "expired"])
def test_protected_route_rejects_invalid_or_expired_tokens(
    api_client, signing_keys, configure_jwks, token_kind
):
    private_key, other_private_key = signing_keys
    configure_jwks([_jwk_set(private_key, "test-key")])
    token = (
        _token(other_private_key)
        if token_kind == "invalid-signature"
        else _token(private_key, exp=int(time.time()) - 1)
    )

    response = api_client.get(
        "/settings",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 401
    assert response.json()["detail"] == "Invalid or missing bearer token"


def test_protected_route_accepts_a_valid_supabase_token(
    api_client, signing_keys, configure_jwks, monkeypatch
):
    private_key, _ = signing_keys
    expected_user = uuid4()
    observed_users = []
    configure_jwks([_jwk_set(private_key, "test-key")])

    def get_settings(user_id):
        observed_users.append(user_id)
        return SettingsPayload(protectedShows=[])

    monkeypatch.setattr(
        settings_route.storage,
        "get_settings",
        get_settings,
    )
    token = _token(private_key, subject=expected_user)

    response = api_client.get(
        "/settings",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 200
    assert response.json() == {"protectedShows": []}
    assert observed_users == [expected_user]


def test_settings_body_cannot_spoof_the_authenticated_user(
    api_client, signing_keys, configure_jwks, monkeypatch
):
    private_key, _ = signing_keys
    authenticated_user = uuid4()
    spoofed_user = uuid4()
    observed_users = []
    configure_jwks([_jwk_set(private_key, "test-key")])

    def save_settings(payload, *, user_id):
        observed_users.append(user_id)
        return payload

    monkeypatch.setattr(
        settings_route.storage,
        "save_settings",
        save_settings,
    )
    response = api_client.post(
        "/settings",
        headers={
            "Authorization": (
                f"Bearer {_token(private_key, subject=authenticated_user)}"
            )
        },
        json={"user_id": str(spoofed_user), "protectedShows": []},
    )

    assert response.status_code == 200
    assert observed_users == [authenticated_user]
