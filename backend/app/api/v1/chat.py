"""AI chat routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.ai.provider import ai_status
from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.models.user import User
from app.schemas.chat import ChatRequest, ChatResponse
from app.services.chat_service import handle_chat_message

router = APIRouter(prefix="/chat", tags=["AI Assistant"])


@router.post("", response_model=ChatResponse)
async def send_message(
    payload: ChatRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ChatResponse:
    return await handle_chat_message(db, user, payload)


@router.get("/status")
def chat_status() -> dict:
    status = ai_status()
    return {
        **status,
        "retrieval": "pgvector" if not settings.is_sqlite else "in-process cosine (SQLite profile)",
        "rag_top_k": settings.RAG_TOP_K,
        "disclaimer": (
            "MediGuard AI answers are general health information, not medical advice, diagnosis or treatment."
        ),
    }
