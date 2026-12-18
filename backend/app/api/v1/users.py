"""User profile, data export and account deletion routes."""
from __future__ import annotations

import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import client_meta, get_current_user
from app.core.errors import UnauthorizedError
from app.core.security import verify_password
from app.db.session import get_db
from app.models.conversation import Conversation
from app.models.document import HealthRecord, UploadedDocument
from app.models.enums import Language, Theme
from app.models.system import Notification
from app.models.user import User
from app.schemas.user import ProfileUpdateRequest, UserResponse
from app.services.audit import record_audit
from app.services.document_service import storage_root

router = APIRouter(prefix="/users", tags=["Users"])


def _apply_profile_updates(user: User, payload: ProfileUpdateRequest) -> None:
    data = payload.model_dump(exclude_unset=True)
    if "full_name" in data and data["full_name"]:
        user.full_name = " ".join(data["full_name"].split())
    profile = user.profile
    for field in (
        "display_name",
        "language",
        "theme",
        "region",
        "chat_history_enabled",
        "document_ai_consent",
        "health_disclaimer_acknowledged",
    ):
        if field in data and data[field] is not None:
            if field == "language":
                profile.language = Language(data[field])
            elif field == "theme":
                profile.theme = Theme(data[field])
            else:
                setattr(profile, field, data[field])


@router.patch("/me/profile", response_model=UserResponse)
def update_profile(
    payload: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    _apply_profile_updates(user, payload)
    record_audit(db, action="user.profile_updated", actor_id=user.id, actor_email=user.email)
    db.commit()
    db.refresh(user)
    return UserResponse.model_validate(user)


@router.get("/me/export")
def export_data(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> Response:
    """Download everything stored about the account as JSON."""
    conversations = db.execute(
        select(Conversation).where(Conversation.user_id == user.id).order_by(Conversation.created_at)
    ).scalars().all()
    documents = db.execute(
        select(UploadedDocument).where(UploadedDocument.user_id == user.id)
    ).scalars().all()
    records = db.execute(select(HealthRecord).where(HealthRecord.user_id == user.id)).scalars().all()
    notifications = db.execute(
        select(Notification).where(Notification.user_id == user.id)
    ).scalars().all()

    payload = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "account": {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "created_at": user.created_at.isoformat(),
            "profile": {
                "language": user.profile.language.value,
                "theme": user.profile.theme.value,
                "region": user.profile.region,
                "chat_history_enabled": user.profile.chat_history_enabled,
                "document_ai_consent": user.profile.document_ai_consent,
            },
        },
        "conversations": [
            {
                "id": conversation.id,
                "title": conversation.title,
                "created_at": conversation.created_at.isoformat(),
                "messages": [
                    {
                        "role": message.role.value,
                        "content": message.content,
                        "created_at": message.created_at.isoformat(),
                        "sources": message.sources,
                    }
                    for message in conversation.messages
                ],
            }
            for conversation in conversations
        ],
        "documents": [
            {
                "id": document.id,
                "title": document.title,
                "original_filename": document.original_filename,
                "status": document.status.value,
                "created_at": document.created_at.isoformat(),
                "extracted_text": document.extracted_text,
                "lab_values": [
                    {
                        "test_name": value.test_name,
                        "raw_value": value.raw_value,
                        "unit": value.unit,
                        "reference_range": value.reference_range,
                        "flag": value.flag.value,
                    }
                    for value in document.lab_values
                ],
            }
            for document in documents
        ],
        "health_records": [
            {
                "id": record.id,
                "title": record.title,
                "category": record.category.value,
                "notes": record.notes,
                "recorded_on": record.recorded_on.isoformat() if record.recorded_on else None,
            }
            for record in records
        ],
        "notifications": [
            {"title": notification.title, "body": notification.body, "created_at": notification.created_at.isoformat()}
            for notification in notifications
        ],
    }
    record_audit(db, action="user.data_exported", actor_id=user.id, actor_email=user.email)
    db.commit()
    return Response(
        content=json.dumps(payload, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="mediguard-export.json"'},
    )


@router.delete("/me", status_code=status.HTTP_204_NO_CONTENT)
def delete_account(
    password: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    if not verify_password(password, user.password_hash):
        raise UnauthorizedError("Password is incorrect.")
    user_id = user.id
    for document in db.execute(select(UploadedDocument).where(UploadedDocument.user_id == user_id)).scalars():
        try:
            (storage_root() / document.stored_path).unlink(missing_ok=True)
        except OSError:  # pragma: no cover
            pass
    record_audit(
        db,
        action="user.account_deleted",
        actor_id=user_id,
        actor_email=user.email,
        ip_address=client_meta(request).get("ip"),
    )
    db.delete(user)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
