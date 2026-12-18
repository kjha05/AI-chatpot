"""Authentication, session and password flows."""
from __future__ import annotations

import logging
from datetime import timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import ConflictError, ForbiddenError, NotFoundError, UnauthorizedError
from app.core.security import (
    TokenError,
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.db.base import utcnow
from app.models.enums import Language
from app.models.user import PasswordResetToken, RefreshToken, User, UserProfile
from app.schemas.auth import RegisterRequest, TokenResponse
from app.services.audit import record_audit
from app.services.notifications import notify

logger = logging.getLogger("mediguard.auth")


def _client_meta(meta: dict | None) -> tuple[str | None, str | None]:
    meta = meta or {}
    return meta.get("user_agent"), meta.get("ip")


def get_by_email(db: Session, email: str) -> User | None:
    return db.execute(select(User).where(User.email == email.lower().strip())).scalar_one_or_none()


def issue_tokens(db: Session, user: User, meta: dict | None = None, *, commit: bool = True) -> TokenResponse:
    user_agent, ip = _client_meta(meta)
    refresh_token, jti, expires_at = create_refresh_token(user.id)
    access_token = create_access_token(user.id, user.role.value, session_id=jti)
    db.add(
        RefreshToken(
            user_id=user.id,
            jti=jti,
            expires_at=expires_at,
            user_agent=(user_agent or "")[:255] or None,
            ip_address=(ip or "")[:64] or None,
        )
    )
    if commit:
        db.commit()
    else:
        db.flush()
    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


def register_user(db: Session, payload: RegisterRequest, meta: dict | None = None) -> tuple[User, TokenResponse]:
    email = payload.email.lower().strip()
    if get_by_email(db, email):
        raise ConflictError("An account with this email already exists.")
    user = User(
        email=email,
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
        profile=UserProfile(language=Language(payload.language), region=settings.DEFAULT_REGION),
    )
    db.add(user)
    db.flush()
    notify(
        db,
        user.id,
        kind="account",
        title="Welcome to MediGuard AI",
        body=(
            "Your account is ready. MediGuard AI provides general health information and "
            "document explanations — it is not a substitute for a doctor."
        ),
        link="/dashboard",
    )
    record_audit(
        db,
        action="auth.register",
        actor_id=user.id,
        actor_email=user.email,
        target_type="user",
        target_id=user.id,
        ip_address=(meta or {}).get("ip"),
    )
    tokens = issue_tokens(db, user, meta, commit=False)
    db.commit()
    db.refresh(user)
    return user, tokens


def authenticate(db: Session, email: str, password: str, meta: dict | None = None) -> tuple[User, TokenResponse]:
    user = get_by_email(db, email)
    if user is None or not verify_password(password, user.password_hash):
        record_audit(
            db,
            action="auth.login_failed",
            actor_email=email.lower()[:320],
            ip_address=(meta or {}).get("ip"),
        )
        db.commit()
        raise UnauthorizedError("Email or password is incorrect.")
    if not user.is_active:
        raise ForbiddenError("This account has been disabled. Please contact support.")
    user.last_login_at = utcnow()
    record_audit(
        db,
        action="auth.login",
        actor_id=user.id,
        actor_email=user.email,
        ip_address=(meta or {}).get("ip"),
    )
    tokens = issue_tokens(db, user, meta, commit=False)
    db.commit()
    db.refresh(user)
    return user, tokens


def _revoke_all(db: Session, user_id: str) -> None:
    now = utcnow()
    sessions = db.execute(
        select(RefreshToken).where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
    ).scalars()
    for session in sessions:
        session.revoked_at = now


def rotate_refresh_token(db: Session, refresh_token: str, meta: dict | None = None) -> tuple[User, TokenResponse]:
    try:
        payload = decode_token(refresh_token, "refresh")
    except TokenError as exc:
        raise UnauthorizedError("Your session has expired. Please sign in again.") from exc

    record = db.execute(select(RefreshToken).where(RefreshToken.jti == payload["jti"])).scalar_one_or_none()
    if record is None:
        raise UnauthorizedError("Your session is no longer valid. Please sign in again.")
    if record.revoked_at is not None:
        # Token replay: treat as compromise and end every session for the account.
        _revoke_all(db, record.user_id)
        record_audit(db, action="auth.refresh_reuse", actor_id=record.user_id, ip_address=(meta or {}).get("ip"))
        db.commit()
        raise UnauthorizedError("Your session has ended for security reasons. Please sign in again.")

    user = db.get(User, record.user_id)
    if user is None or not user.is_active:
        raise UnauthorizedError("Your account is not available. Please sign in again.")
    record.revoked_at = utcnow()
    tokens = issue_tokens(db, user, meta, commit=False)
    db.commit()
    db.refresh(user)
    return user, tokens


def logout(db: Session, user: User, refresh_token: str | None, all_sessions: bool, meta: dict | None = None) -> int:
    revoked = 0
    if all_sessions:
        now = utcnow()
        sessions = db.execute(
            select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
        ).scalars()
        for session in sessions:
            session.revoked_at = now
            revoked += 1
    elif refresh_token:
        try:
            payload = decode_token(refresh_token, "refresh")
        except TokenError:
            payload = None
        if payload:
            record = db.execute(select(RefreshToken).where(RefreshToken.jti == payload["jti"])).scalar_one_or_none()
            if record and record.user_id == user.id and record.revoked_at is None:
                record.revoked_at = utcnow()
                revoked += 1
    record_audit(db, action="auth.logout", actor_id=user.id, meta={"all_sessions": all_sessions}, ip_address=(meta or {}).get("ip"))
    db.commit()
    return revoked


def change_password(db: Session, user: User, current_password: str, new_password: str, meta: dict | None = None) -> None:
    if not verify_password(current_password, user.password_hash):
        raise UnauthorizedError("Your current password is incorrect.")
    if verify_password(new_password, user.password_hash):
        raise ConflictError("Please choose a password different from your current one.")
    user.password_hash = hash_password(new_password)
    _revoke_all(db, user.id)
    notify(
        db,
        user.id,
        kind="security",
        title="Password changed",
        body="Your password was changed and all other sessions were signed out. If this was not you, contact support immediately.",
        link="/settings",
    )
    record_audit(db, action="auth.password_changed", actor_id=user.id, actor_email=user.email, ip_address=(meta or {}).get("ip"))
    db.commit()


def request_password_reset(db: Session, email: str, meta: dict | None = None) -> str | None:
    """Create a single-use reset token. Returns None when the email is unknown so
    the endpoint never reveals whether an account exists."""
    user = get_by_email(db, email)
    if user is None or not user.is_active:
        return None
    now = utcnow()
    existing = db.execute(
        select(PasswordResetToken).where(
            PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None)
        )
    ).scalars()
    for token in existing:
        token.used_at = now
    raw_token = generate_opaque_token(32)
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=utcnow() + timedelta(minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES),
        )
    )
    record_audit(db, action="auth.password_reset_requested", actor_id=user.id, ip_address=(meta or {}).get("ip"))
    db.commit()
    logger.info("Password reset token issued for user %s", user.id)
    return raw_token


def reset_password(db: Session, raw_token: str, new_password: str, meta: dict | None = None) -> None:
    token_hash = hash_token(raw_token)
    record = db.execute(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
    ).scalar_one_or_none()
    if record is None:
        raise UnauthorizedError("This reset link is invalid.")
    if record.used_at is not None:
        raise UnauthorizedError("This reset link has already been used.")
    expires_at = record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < utcnow():
        raise UnauthorizedError("This reset link has expired. Please request a new one.")

    user = db.get(User, record.user_id)
    if user is None or not user.is_active:
        raise NotFoundError("This account is not available.")
    user.password_hash = hash_password(new_password)
    record.used_at = utcnow()
    _revoke_all(db, user.id)
    notify(
        db,
        user.id,
        kind="security",
        title="Password reset completed",
        body="Your password was reset and existing sessions were signed out.",
        link="/settings",
    )
    record_audit(db, action="auth.password_reset", actor_id=user.id, ip_address=(meta or {}).get("ip"))
    db.commit()
