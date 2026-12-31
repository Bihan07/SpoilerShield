import os
from functools import lru_cache
from typing import Annotated
from urllib.parse import urlsplit
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWK, PyJWKClient, PyJWKSet
from jwt.exceptions import PyJWKClientConnectionError, PyJWTError

from services.pairing_errors import PairingStorageUnavailableError

JWT_ALGORITHM = "ES256"
JWT_AUDIENCE = "authenticated"
JWKS_CACHE_SECONDS = 300
JWKS_TIMEOUT_SECONDS = 5

_bearer_scheme = HTTPBearer(auto_error=False)


class SupabaseConfigurationError(Exception):
    pass


class SupabaseJWKSResponseError(Exception):
    pass


class SupabaseJWKSClient(PyJWKClient):
    def fetch_data(self):
        try:
            jwks = super().fetch_data()
        except PyJWKClientConnectionError:
            raise
        except (PyJWTError, TypeError, ValueError) as error:
            raise SupabaseJWKSResponseError from error

        if not isinstance(jwks, dict) or not isinstance(jwks.get("keys"), list):
            raise SupabaseJWKSResponseError

        try:
            PyJWKSet.from_dict(jwks)
        except (PyJWTError, TypeError, ValueError) as error:
            raise SupabaseJWKSResponseError from error
        return jwks

    def get_signing_keys(self, refresh: bool = False) -> list[PyJWK]:
        try:
            signing_keys = super().get_signing_keys(refresh)
        except (PyJWTError, TypeError, ValueError) as error:
            raise SupabaseJWKSResponseError from error

        signing_keys = [
            key
            for key in signing_keys
            if key.algorithm_name == JWT_ALGORITHM
            and key.public_key_use == "sig"
        ]
        if not signing_keys:
            raise SupabaseJWKSResponseError
        return signing_keys


def _get_supabase_auth_urls() -> tuple[str, str]:
    configured_url = os.getenv("SUPABASE_URL", "").strip()
    try:
        parsed_url = urlsplit(configured_url)
        is_local_http = (
            parsed_url.scheme == "http"
            and parsed_url.hostname in {"localhost", "127.0.0.1", "::1"}
        )
        if (
            not parsed_url.netloc
            or (parsed_url.scheme != "https" and not is_local_http)
            or parsed_url.username is not None
            or parsed_url.password is not None
            or parsed_url.path not in {"", "/"}
            or parsed_url.query
            or parsed_url.fragment
        ):
            raise SupabaseConfigurationError
    except ValueError as error:
        raise SupabaseConfigurationError from error

    project_url = f"{parsed_url.scheme}://{parsed_url.netloc}"
    issuer = f"{project_url}/auth/v1"
    return issuer, f"{issuer}/.well-known/jwks.json"


@lru_cache(maxsize=4)
def _get_jwks_client(jwks_url: str) -> SupabaseJWKSClient:
    return SupabaseJWKSClient(
        jwks_url,
        cache_jwk_set=True,
        lifespan=JWKS_CACHE_SECONDS,
        timeout=JWKS_TIMEOUT_SECONDS,
        cooldown_duration=0,
    )


def _unauthorized() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or missing bearer token",
        headers={"WWW-Authenticate": "Bearer"},
    )


def _auth_service_unavailable() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Authentication service temporarily unavailable",
    )


def _get_bearer_token(
    credentials: HTTPAuthorizationCredentials | None,
) -> str:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise _unauthorized()
    return credentials.credentials


def _verify_supabase_access_token(token: str) -> UUID:
    try:
        token_header = jwt.get_unverified_header(token)
        if token_header.get("alg") != JWT_ALGORITHM:
            raise _unauthorized()

        key_id = token_header.get("kid")
        if not isinstance(key_id, str) or not key_id:
            raise _unauthorized()

        issuer, jwks_url = _get_supabase_auth_urls()
        signing_key = _get_jwks_client(jwks_url).get_signing_key_from_jwt(
            token
        )
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=[JWT_ALGORITHM],
            audience=JWT_AUDIENCE,
            issuer=issuer,
            options={"require": ["iss", "aud", "exp", "sub"]},
        )
        subject = claims.get("sub")
        if not isinstance(subject, str):
            raise _unauthorized()
        return UUID(subject)
    except SupabaseConfigurationError:
        raise _auth_service_unavailable() from None
    except SupabaseJWKSResponseError:
        raise _auth_service_unavailable() from None
    except PyJWKClientConnectionError:
        raise _auth_service_unavailable() from None
    except (PyJWTError, TypeError, ValueError):
        raise _unauthorized() from None


def get_current_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(_bearer_scheme),
    ],
) -> UUID:
    token = _get_bearer_token(credentials)
    if token.startswith("ssx_"):
        from services import pairing

        try:
            user_id = pairing.authenticate_extension_credential(token)
        except PairingStorageUnavailableError:
            raise _auth_service_unavailable() from None
        if user_id is None:
            raise _unauthorized()
        return user_id
    return _verify_supabase_access_token(token)


def get_current_dashboard_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(_bearer_scheme),
    ],
) -> UUID:
    token = _get_bearer_token(credentials)
    if token.startswith("ssx_"):
        raise _unauthorized()
    return _verify_supabase_access_token(token)
