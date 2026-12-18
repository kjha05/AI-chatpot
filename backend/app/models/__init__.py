"""Import every model so SQLAlchemy metadata is complete."""
from app.models.conversation import Conversation, Message
from app.models.document import DocumentLabValue, HealthRecord, UploadedDocument
from app.models.enums import (
    ContentStatus,
    DocumentStatus,
    FeedbackStatus,
    HealthRecordCategory,
    LabFlag,
    Language,
    MessageRole,
    SafetyLevel,
    Theme,
    UserRole,
)
from app.models.knowledge import Disease, KnowledgeChunk, KnowledgeSource, MedicalReference, Symptom
from app.models.system import ErrorLog, Feedback, Notification
from app.models.user import AuditLog, PasswordResetToken, RefreshToken, User, UserProfile

__all__ = [
    "AuditLog",
    "ContentStatus",
    "Conversation",
    "Disease",
    "DocumentLabValue",
    "DocumentStatus",
    "ErrorLog",
    "Feedback",
    "FeedbackStatus",
    "HealthRecord",
    "HealthRecordCategory",
    "KnowledgeChunk",
    "KnowledgeSource",
    "LabFlag",
    "Language",
    "MedicalReference",
    "Message",
    "MessageRole",
    "Notification",
    "PasswordResetToken",
    "RefreshToken",
    "SafetyLevel",
    "Symptom",
    "Theme",
    "UploadedDocument",
    "User",
    "UserProfile",
    "UserRole",
]
