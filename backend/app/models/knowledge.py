"""Knowledge base, disease library, references and symptom catalogue models."""
from __future__ import annotations

from datetime import datetime

from sqlalchemy import DateTime, Enum, ForeignKey, Index, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, UUIDPrimaryKeyMixin, utcnow
from app.models.enums import ContentStatus


class Disease(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "diseases"

    slug: Mapped[str] = mapped_column(String(120), nullable=False, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    category: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    summary: Mapped[str] = mapped_column(String(400), nullable=False, default="")
    overview: Mapped[str] = mapped_column(Text, nullable=False)
    symptoms: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    risk_factors: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    prevention: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    treatment_info: Mapped[str] = mapped_column(Text, nullable=False, default="")
    when_to_seek_care: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    status: Mapped[ContentStatus] = mapped_column(
        Enum(ContentStatus, native_enum=False, length=16), nullable=False, default=ContentStatus.draft
    )
    last_reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    reviewed_by: Mapped[str | None] = mapped_column(String(120), nullable=True)
    search_text: Mapped[str] = mapped_column(Text, nullable=False, default="")

    references: Mapped[list["MedicalReference"]] = relationship(
        back_populates="disease", cascade="all, delete-orphan", passive_deletes=True
    )


class KnowledgeSource(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "knowledge_sources"

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    publisher: Mapped[str] = mapped_column(String(160), nullable=False)
    url: Mapped[str] = mapped_column(String(500), nullable=False)
    license_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    status: Mapped[ContentStatus] = mapped_column(
        Enum(ContentStatus, native_enum=False, length=16), nullable=False, default=ContentStatus.published
    )
    created_by: Mapped[str | None] = mapped_column(String(36), nullable=True)

    chunks: Mapped[list["KnowledgeChunk"]] = relationship(
        back_populates="source", cascade="all, delete-orphan", passive_deletes=True
    )


class KnowledgeChunk(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "knowledge_chunks"
    __table_args__ = (Index("ix_knowledge_chunks_source_index", "source_id", "chunk_index"),)

    source_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("knowledge_sources.id", ondelete="CASCADE"), nullable=False, index=True
    )
    disease_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("diseases.id", ondelete="CASCADE"), nullable=True, index=True
    )
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    # Embeddings are stored as JSON so the application works on SQLite and PostgreSQL.
    # On PostgreSQL the Alembic migration additionally maintains a pgvector column
    # (embedding_vec) with an HNSW cosine index for fast similarity search.
    embedding: Mapped[list | None] = mapped_column(JSON, nullable=True)
    embedding_model: Mapped[str] = mapped_column(String(80), nullable=False, default="local-hash-v1")
    embedding_dim: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    source: Mapped[KnowledgeSource] = relationship(back_populates="chunks")


class MedicalReference(Base, UUIDPrimaryKeyMixin):
    __tablename__ = "medical_references"

    disease_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("diseases.id", ondelete="CASCADE"), nullable=True, index=True
    )
    source_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("knowledge_sources.id", ondelete="SET NULL"), nullable=True
    )
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    publisher: Mapped[str] = mapped_column(String(160), nullable=False)
    url: Mapped[str] = mapped_column(String(500), nullable=False)
    accessed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    disease: Mapped[Disease | None] = relationship(back_populates="references")


class Symptom(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "symptoms"

    slug: Mapped[str] = mapped_column(String(100), nullable=False, unique=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    category: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    common_causes: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    self_care: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    urgent_signs: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    is_red_flag: Mapped[bool] = mapped_column(nullable=False, default=False)
