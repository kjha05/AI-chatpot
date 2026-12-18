"""Chat and conversation schemas."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class SourceRef(BaseModel):
    title: str
    publisher: str
    url: str
    snippet: str | None = None


class SafetyNotice(BaseModel):
    level: Literal["none", "info", "caution", "urgent", "emergency"] = "info"
    title: str
    message: str
    red_flags: list[str] = Field(default_factory=list)
    emergency_numbers: dict[str, str] | None = None


class MessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    role: str
    content: str
    sources: list[SourceRef] = Field(default_factory=list)
    safety_level: str = "none"
    provider: str | None = None
    model: str | None = None
    grounded: bool = False
    created_at: datetime


class ConversationSummary(BaseModel):
    id: str
    title: str
    language: str
    created_at: datetime
    updated_at: datetime
    message_count: int = 0
    last_message_preview: str | None = None


class ConversationDetail(ConversationSummary):
    messages: list[MessageResponse] = Field(default_factory=list)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    conversation_id: str | None = None
    language: Literal["en", "hi", "mr"] | None = None


class ChatResponse(BaseModel):
    conversation_id: str
    conversation_title: str
    user_message: MessageResponse
    assistant_message: MessageResponse
    safety: SafetyNotice
    ai_mode: Literal["live", "degraded", "unavailable"]
    notice: str | None = None
