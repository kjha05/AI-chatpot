"""User feedback routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.enums import FeedbackStatus
from app.models.system import Feedback
from app.models.user import User
from app.schemas.system import FeedbackCreateRequest, FeedbackResponse

router = APIRouter(prefix="/feedback", tags=["Feedback"])


@router.post("", response_model=FeedbackResponse, status_code=status.HTTP_201_CREATED)
def submit_feedback(
    payload: FeedbackCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> FeedbackResponse:
    feedback = Feedback(
        user_id=user.id,
        category=payload.category,
        message=payload.message.strip(),
        rating=payload.rating,
        status=FeedbackStatus.open.value,
    )
    db.add(feedback)
    db.commit()
    db.refresh(feedback)
    return FeedbackResponse(
        id=feedback.id,
        category=feedback.category,
        message=feedback.message,
        rating=feedback.rating,
        status=feedback.status,
        admin_note=feedback.admin_note,
        created_at=feedback.created_at,
        resolved_at=feedback.resolved_at,
        user_email=user.email,
    )


@router.get("/me", response_model=list[FeedbackResponse])
def my_feedback(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[FeedbackResponse]:
    rows = db.execute(
        select(Feedback).where(Feedback.user_id == user.id).order_by(Feedback.created_at.desc())
    ).scalars().all()
    return [
        FeedbackResponse(
            id=row.id,
            category=row.category,
            message=row.message,
            rating=row.rating,
            status=row.status,
            admin_note=row.admin_note,
            created_at=row.created_at,
            resolved_at=row.resolved_at,
            user_email=user.email,
        )
        for row in rows
    ]
