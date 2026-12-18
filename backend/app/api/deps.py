"""Shared FastAPI dependencies: authentication, authorisation and request metadata."""
from __future__ import annotations

from dataclasses import dataclass

from fastapi import Depends, Query, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.errors import ForbiddenError, UnauthorizedError
from app.core.security import TokenError, decode_token
from app.db.session import get_db
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class CurrentAuth:
    user: User
    claims: dict


def get_current_auth(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> CurrentAuth:
    if credentials is None or not credentials.credentials:
        raise UnauthorizedError("Please sign in to continue.")
    try:
        claims = decode_token(credentials.credentials, "access")
    except TokenError as exc:
        raise UnauthorizedError("Your session has expired. Please sign in again.") from exc
    user = db.get(User, claims["sub"])
    if user is None or not user.is_active:
        raise UnauthorizedError("Your account is not available. Please sign in again.")
    request.state.user_id = user.id
    request.state.access_claims = claims
    return CurrentAuth(user=user, claims=claims)


def get_current_user(auth: CurrentAuth = Depends(get_current_auth)) -> User:
    return auth.user


def require_admin(auth: CurrentAuth = Depends(get_current_auth)) -> User:
    if auth.user.role.value != "admin":
        raise ForbiddenError("Administrator access is required.")
    return auth.user


def client_meta(request: Request) -> dict:
    forwarded = request.headers.get("x-forwarded-for")
    ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else None)
    return {
        "ip": ip,
        "user_agent": request.headers.get("user-agent", "")[:255],
    }


def pagination(
    page: int = Query(default=1, ge=1, le=10_000),
    page_size: int = Query(default=20, ge=1, le=100),
) -> dict:
    return {"page": page, "page_size": page_size, "offset": (page - 1) * page_size}
