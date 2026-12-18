"""User and profile schemas."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class ProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    display_name: str | None = None
    language: str = "en"
    theme: str = "system"
    region: str = "IN"
    chat_history_enabled: bool = True
    document_ai_consent: bool = False
    health_disclaimer_acknowledged: bool = False


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: EmailStr
    full_name: str
    role: str
    is_active: bool
    email_verified: bool
    created_at: datetime
    last_login_at: datetime | None = None
    profile: ProfileResponse | None = None


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    display_name: str | None = Field(default=None, max_length=120)
    language: Literal["en", "hi", "mr"] | None = None
    theme: Literal["light", "dark", "system"] | None = None
    region: str | None = Field(default=None, min_length=2, max_length=8)
    chat_history_enabled: bool | None = None
    document_ai_consent: bool | None = None
    health_disclaimer_acknowledged: bool | None = None


class SessionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    created_at: datetime
    expires_at: datetime
    user_agent: str | None = None
    ip_address: str | None = None
    current: bool = False


class AuthSessionResponse(BaseModel):
    user: UserResponse
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int
