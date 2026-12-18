"""Notification, feedback and admin schemas."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    kind: str
    title: str
    body: str
    link: str | None = None
    read_at: datetime | None = None
    created_at: datetime


class NotificationListResponse(BaseModel):
    items: list[NotificationResponse]
    unread: int


class FeedbackCreateRequest(BaseModel):
    category: Literal["general", "bug", "content", "safety", "feature"] = "general"
    message: str = Field(min_length=5, max_length=2000)
    rating: int | None = Field(default=None, ge=1, le=5)


class FeedbackResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    category: str
    message: str
    rating: int | None = None
    status: str
    admin_note: str | None = None
    created_at: datetime
    resolved_at: datetime | None = None
    user_email: EmailStr | None = None


class FeedbackResolveRequest(BaseModel):
    admin_note: str | None = Field(default=None, max_length=2000)
    resolved: bool = True


class AdminUserResponse(BaseModel):
    id: str
    email: EmailStr
    full_name: str
    role: str
    is_active: bool
    created_at: datetime
    last_login_at: datetime | None = None
    conversation_count: int = 0
    document_count: int = 0


class AdminUserUpdateRequest(BaseModel):
    role: Literal["user", "admin"] | None = None
    is_active: bool | None = None


class AdminStatsResponse(BaseModel):
    users_total: int
    users_active_7d: int
    admins: int
    conversations_total: int
    messages_total: int
    messages_7d: int
    documents_total: int
    documents_failed: int
    diseases_published: int
    diseases_in_review: int
    knowledge_sources: int
    knowledge_chunks: int
    feedback_open: int
    safety_events_7d: int
    ai_mode: str
    ai_model: str
    ai_configured: bool
    usage_by_day: list[dict]


class AdminHealthResponse(BaseModel):
    status: str
    database: str
    ai_provider: str
    ai_mode: str
    ocr_available: bool
    uploads_writable: bool
    environment: str
    version: str
    warnings: list[str]
    error_logs_recent: int


class ErrorLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    path: str
    method: str
    status_code: int
    message: str
    created_at: datetime


class KnowledgeSourceCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    publisher: str = Field(min_length=2, max_length=160)
    url: str = Field(min_length=8, max_length=500)
    license_note: str | None = Field(default=None, max_length=300)
    content: str = Field(min_length=40, description="Approved text to chunk and embed for retrieval")


class KnowledgeSourceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    publisher: str
    url: str
    status: str
    license_note: str | None = None
    created_at: datetime
    chunk_count: int = 0


class IngestResponse(BaseModel):
    source_id: str
    chunks_created: int
    embedding_model: str
