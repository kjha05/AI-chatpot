"""Shared enumerations for domain models."""
from __future__ import annotations

from enum import Enum


class StrEnum(str, Enum):
    def __str__(self) -> str:  # pragma: no cover - trivial
        return self.value


class UserRole(StrEnum):
    user = "user"
    admin = "admin"


class Language(StrEnum):
    en = "en"
    hi = "hi"
    mr = "mr"


class Theme(StrEnum):
    light = "light"
    dark = "dark"
    system = "system"


class MessageRole(StrEnum):
    user = "user"
    assistant = "assistant"
    system = "system"


class SafetyLevel(StrEnum):
    none = "none"
    info = "info"
    caution = "caution"
    urgent = "urgent"
    emergency = "emergency"


class DocumentStatus(StrEnum):
    pending = "pending"
    processing = "processing"
    ready = "ready"
    failed = "failed"


class LabFlag(StrEnum):
    normal = "normal"
    high = "high"
    low = "low"
    unknown = "unknown"


class HealthRecordCategory(StrEnum):
    report = "report"
    lab_result = "lab_result"
    prescription = "prescription"
    imaging = "imaging"
    vaccination = "vaccination"
    consultation = "consultation"
    note = "note"
    other = "other"


class ContentStatus(StrEnum):
    draft = "draft"
    in_review = "in_review"
    published = "published"
    archived = "archived"


class FeedbackStatus(StrEnum):
    open = "open"
    resolved = "resolved"
