"""Uploaded documents, extracted lab values and health records."""
from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Boolean, Date, DateTime, Enum, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utcnow
from app.models.enums import DocumentStatus, HealthRecordCategory, LabFlag


class UploadedDocument(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "uploaded_documents"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_path: Mapped[str] = mapped_column(String(400), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256: Mapped[str] = mapped_column(String(64), nullable=False)
    page_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    status: Mapped[DocumentStatus] = mapped_column(
        Enum(DocumentStatus, native_enum=False, length=16), nullable=False, default=DocumentStatus.pending
    )
    processing_error: Mapped[str | None] = mapped_column(String(400), nullable=True)
    extracted_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    ocr_used: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    ai_processing_consented: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    lab_values: Mapped[list["DocumentLabValue"]] = relationship(
        back_populates="document", cascade="all, delete-orphan", passive_deletes=True
    )

    user: Mapped["User"] = relationship(back_populates="documents")  # noqa: F821


class DocumentLabValue(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "document_lab_values"

    document_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("uploaded_documents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    test_name: Mapped[str] = mapped_column(String(120), nullable=False)
    raw_value: Mapped[str] = mapped_column(String(60), nullable=False)
    numeric_value: Mapped[float | None] = mapped_column(nullable=True)
    unit: Mapped[str | None] = mapped_column(String(40), nullable=True)
    reference_range: Mapped[str | None] = mapped_column(String(80), nullable=True)
    flag: Mapped[LabFlag] = mapped_column(
        Enum(LabFlag, native_enum=False, length=12), nullable=False, default=LabFlag.unknown
    )
    # Structured records only become part of the health record after explicit user confirmation.
    confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    document: Mapped[UploadedDocument] = relationship(back_populates="lab_values")


class HealthRecord(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "health_records"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[HealthRecordCategory] = mapped_column(
        Enum(HealthRecordCategory, native_enum=False, length=24),
        nullable=False,
        default=HealthRecordCategory.note,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    recorded_on: Mapped[date | None] = mapped_column(Date, nullable=True)
    document_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("uploaded_documents.id", ondelete="SET NULL"), nullable=True, index=True
    )
    tags: Mapped[list] = mapped_column(JSON, nullable=False, default=list)

    user: Mapped["User"] = relationship(back_populates="health_records")  # noqa: F821
