"""Password hashing and JWT token helpers."""
from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

import bcrypt
import jwt

from app.core.config import settings

ALGORITHM = "HS256"
TokenType = Literal["access", "refresh", "reset"]


class TokenError(Exception):
    """Raised when a JWT is missing, malformed, expired or of the wrong type."""


def _bcrypt_bytes(password: str) -> bytes:
    # bcrypt only considers the first 72 bytes; truncate explicitly so that
    # hashing and verification always agree.
    return password.encode("utf-8")[:72]


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_bcrypt_bytes(password), bcrypt.gensalt(rounds=settings.BCRYPT_ROUNDS)).decode()


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(_bcrypt_bytes(password), password_hash.encode())
    except (ValueError, TypeError):
        return False


def hash_token(token: str) -> str:
    """Hash opaque tokens (password reset) before storing them."""
    return hashlib.sha256(token.encode()).hexdigest()


def generate_opaque_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def _encode(subject: str, token_type: TokenType, expires_delta: timedelta, extra: dict[str, Any] | None = None) -> tuple[str, str, datetime]:
    now = datetime.now(timezone.utc)
    expires_at = now + expires_delta
    jti = uuid.uuid4().hex
    payload: dict[str, Any] = {
        "sub": subject,
        "type": token_type,
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(expires_at.timestamp()),
    }
    if extra:
        payload.update(extra)
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=ALGORITHM), jti, expires_at


def create_access_token(user_id: str, role: str, session_id: str | None = None) -> str:
    extra = {"role": role}
    if session_id:
        extra["sid"] = session_id
    token, _, _ = _encode(
        user_id,
        "access",
        timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        extra,
    )
    return token


def create_refresh_token(user_id: str) -> tuple[str, str, datetime]:
    return _encode(user_id, "refresh", timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS))


def create_reset_token(user_id: str) -> tuple[str, str, datetime]:
    return _encode(
        user_id,
        "reset",
        timedelta(minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES),
    )


def decode_token(token: str, expected_type: TokenType) -> dict[str, Any]:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.ExpiredSignatureError as exc:
        raise TokenError("Token has expired") from exc
    except jwt.PyJWTError as exc:
        raise TokenError("Token is invalid") from exc
    if payload.get("type") != expected_type:
        raise TokenError("Unexpected token type")
    if not payload.get("sub"):
        raise TokenError("Token is missing a subject")
    return payload
