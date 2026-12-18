"""Authentication routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import CurrentAuth, client_meta, get_current_auth, get_current_user
from app.core.config import settings
from app.core.errors import NotFoundError
from app.db.base import utcnow
from app.db.session import get_db
from app.models.user import RefreshToken, User, UserProfile
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    ForgotPasswordResponse,
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
)
from app.schemas.common import MessageResponse
from app.schemas.user import AuthSessionResponse, SessionResponse, UserResponse
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


def session_response(user: User, tokens: TokenResponse) -> AuthSessionResponse:
    return AuthSessionResponse(
        user=UserResponse.model_validate(user),
        access_token=tokens.access_token,
        refresh_token=tokens.refresh_token,
        token_type=tokens.token_type,
        expires_in=tokens.expires_in,
    )


@router.post("/register", response_model=AuthSessionResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)) -> AuthSessionResponse:
    user, tokens = auth_service.register_user(db, payload, client_meta(request))
    return session_response(user, tokens)


@router.post("/login", response_model=AuthSessionResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)) -> AuthSessionResponse:
    user, tokens = auth_service.authenticate(db, payload.email, payload.password, client_meta(request))
    return session_response(user, tokens)


@router.post("/refresh", response_model=TokenResponse)
def refresh(payload: RefreshRequest, request: Request, db: Session = Depends(get_db)) -> TokenResponse:
    _, tokens = auth_service.rotate_refresh_token(db, payload.refresh_token, client_meta(request))
    return tokens


@router.post("/logout", response_model=MessageResponse)
def logout(
    payload: LogoutRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    revoked = auth_service.logout(db, user, payload.refresh_token, payload.all_sessions, client_meta(request))
    return MessageResponse(message=f"Signed out. {revoked} session(s) ended.")


@router.get("/me", response_model=UserResponse)
def me(user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(user)


@router.get("/sessions", response_model=list[SessionResponse])
def sessions(auth: CurrentAuth = Depends(get_current_auth), db: Session = Depends(get_db)) -> list[SessionResponse]:
    rows = db.execute(
        select(RefreshToken)
        .where(RefreshToken.user_id == auth.user.id, RefreshToken.revoked_at.is_(None))
        .order_by(RefreshToken.created_at.desc())
    ).scalars().all()
    current_jti = auth.claims.get("sid")
    return [
        SessionResponse(
            id=row.id,
            created_at=row.created_at,
            expires_at=row.expires_at,
            user_agent=row.user_agent,
            ip_address=row.ip_address,
            current=row.jti == current_jti,
        )
        for row in rows
        if row.active
    ]


@router.delete("/sessions/{session_id}", response_model=MessageResponse)
def revoke_session(
    session_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    record = db.get(RefreshToken, session_id)
    if record is None or record.user_id != user.id:
        raise NotFoundError("Session not found.")
    if record.revoked_at is None:
        record.revoked_at = utcnow()
        db.commit()
    return MessageResponse(message="Session signed out.")


@router.post("/change-password", response_model=MessageResponse)
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> MessageResponse:
    auth_service.change_password(db, user, payload.current_password, payload.new_password, client_meta(request))
    return MessageResponse(message="Password updated. Other sessions have been signed out.")


@router.post("/forgot-password", response_model=ForgotPasswordResponse)
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> ForgotPasswordResponse:
    token = auth_service.request_password_reset(db, payload.email, client_meta(request))
    # Email delivery is not configured in this deployment, so the token is only
    # returned outside production to keep the reset flow testable locally.
    dev_token = token if token and settings.ENVIRONMENT != "production" else None
    return ForgotPasswordResponse(
        message="If an account exists for that email, a password reset link has been created.",
        dev_reset_token=dev_token,
    )


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> MessageResponse:
    auth_service.reset_password(db, payload.token, payload.new_password, client_meta(request))
    return MessageResponse(message="Password reset. Please sign in with your new password.")


@router.post("/accept-disclaimer", response_model=UserResponse)
def accept_disclaimer(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> UserResponse:
    profile = user.profile
    if profile is None:
        profile = UserProfile(user_id=user.id)
        db.add(profile)
        user.profile = profile
    profile.health_disclaimer_acknowledged = True
    db.commit()
    db.refresh(user)
    return UserResponse.model_validate(user)
