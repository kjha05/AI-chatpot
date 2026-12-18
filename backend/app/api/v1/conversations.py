"""Conversation history routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, pagination
from app.core.errors import NotFoundError
from app.db.session import get_db
from app.models.conversation import Conversation, Message
from app.models.user import User
from app.schemas.chat import ConversationDetail, ConversationSummary, MessageResponse
from app.schemas.common import Page

router = APIRouter(prefix="/conversations", tags=["Conversations"])


def _owned(db: Session, user: User, conversation_id: str) -> Conversation:
    conversation = db.get(Conversation, conversation_id)
    if conversation is None or conversation.user_id != user.id:
        raise NotFoundError("Conversation not found.")
    return conversation


@router.get("", response_model=Page[ConversationSummary])
def list_conversations(
    q: str | None = Query(default=None, max_length=120),
    page_params: dict = Depends(pagination),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[ConversationSummary]:
    query = select(Conversation).where(Conversation.user_id == user.id)
    count_query = select(func.count(Conversation.id)).where(Conversation.user_id == user.id)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.where(Conversation.title.ilike(pattern))
        count_query = count_query.where(Conversation.title.ilike(pattern))
    total = int(db.execute(count_query).scalar_one())
    conversations = db.execute(
        query.order_by(Conversation.updated_at.desc())
        .offset(page_params["offset"])
        .limit(page_params["page_size"])
    ).scalars().all()

    items: list[ConversationSummary] = []
    for conversation in conversations:
        message_count = int(
            db.execute(
                select(func.count(Message.id)).where(Message.conversation_id == conversation.id)
            ).scalar_one()
        )
        last = db.execute(
            select(Message)
            .where(Message.conversation_id == conversation.id)
            .order_by(Message.created_at.desc())
            .limit(1)
        ).scalar_one_or_none()
        items.append(
            ConversationSummary(
                id=conversation.id,
                title=conversation.title,
                language=conversation.language.value,
                created_at=conversation.created_at,
                updated_at=conversation.updated_at,
                message_count=message_count,
                last_message_preview=(last.content[:140] if last else None),
            )
        )
    return Page.build(items, total, page_params["page"], page_params["page_size"])


@router.get("/{conversation_id}", response_model=ConversationDetail)
def get_conversation(
    conversation_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationDetail:
    conversation = _owned(db, user, conversation_id)
    messages = db.execute(
        select(Message).where(Message.conversation_id == conversation.id).order_by(Message.created_at)
    ).scalars().all()
    last = messages[-1] if messages else None
    return ConversationDetail(
        id=conversation.id,
        title=conversation.title,
        language=conversation.language.value,
        created_at=conversation.created_at,
        updated_at=conversation.updated_at,
        message_count=len(messages),
        last_message_preview=(last.content[:140] if last else None),
        messages=[MessageResponse.model_validate(message) for message in messages],
    )


@router.patch("/{conversation_id}", response_model=ConversationSummary)
def rename_conversation(
    conversation_id: str,
    title: str = Query(min_length=1, max_length=160),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationSummary:
    conversation = _owned(db, user, conversation_id)
    conversation.title = title.strip()
    db.commit()
    db.refresh(conversation)
    return ConversationSummary(
        id=conversation.id,
        title=conversation.title,
        language=conversation.language.value,
        created_at=conversation.created_at,
        updated_at=conversation.updated_at,
        message_count=0,
    )


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    conversation_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    conversation = _owned(db, user, conversation_id)
    db.delete(conversation)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
def delete_all_conversations(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    conversations = db.execute(select(Conversation).where(Conversation.user_id == user.id)).scalars().all()
    for conversation in conversations:
        db.delete(conversation)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
