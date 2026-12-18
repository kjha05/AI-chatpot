"""Idempotent database seeding for curated content and the first administrator."""
from __future__ import annotations

import json
import logging
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.base import AIProviderError
from app.core.config import settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models.enums import ContentStatus, UserRole
from app.models.knowledge import Disease, KnowledgeChunk, KnowledgeSource, MedicalReference, Symptom
from app.models.user import User, UserProfile
from app.rag.ingest import ingest_disease, ingest_text

logger = logging.getLogger("mediguard.seed")
DATA_DIR = Path(__file__).resolve().parent


def _load(name: str) -> list | dict:
    return json.loads((DATA_DIR / name).read_text(encoding="utf-8"))


def _seed_symptoms(db: Session) -> None:
    for item in _load("symptoms.json"):
        existing = db.execute(select(Symptom).where(Symptom.slug == item["slug"])).scalar_one_or_none()
        if existing is None:
            db.add(Symptom(**item))
    db.commit()


def _disease_search_text(item: dict) -> str:
    return " ".join(
        str(part)
        for part in [
            item["name"],
            item["category"],
            item["summary"],
            item["overview"],
            " ".join(item.get("symptoms", [])),
            " ".join(item.get("risk_factors", [])),
            " ".join(item.get("prevention", [])),
        ]
    ).lower()


def _seed_diseases(db: Session) -> None:
    for item in _load("diseases.json"):
        disease = db.execute(select(Disease).where(Disease.slug == item["slug"])).scalar_one_or_none()
        if disease is not None:
            continue
        disease = Disease(
            slug=item["slug"],
            name=item["name"],
            category=item["category"],
            summary=item["summary"],
            overview=item["overview"],
            symptoms=item["symptoms"],
            risk_factors=item["risk_factors"],
            prevention=item["prevention"],
            treatment_info=item["treatment_info"],
            when_to_seek_care=item["when_to_seek_care"],
            status=ContentStatus.published,
            search_text=_disease_search_text(item),
            reviewed_by="MediGuard editorial seed",
        )
        db.add(disease)
        db.flush()
        for reference in item["references"]:
            db.add(
                MedicalReference(
                    disease_id=disease.id,
                    title=reference["title"],
                    publisher=reference["publisher"],
                    url=reference["url"],
                )
            )
    db.commit()


def _seed_knowledge_sources(db: Session) -> None:
    for item in _load("knowledge_sources.json"):
        existing = db.execute(
            select(KnowledgeSource).where(KnowledgeSource.title == item["title"])
        ).scalar_one_or_none()
        if existing is None:
            db.add(
                KnowledgeSource(
                    title=item["title"],
                    publisher=item["publisher"],
                    url=item["url"],
                    license_note=item.get("license_note"),
                    status=ContentStatus.published,
                )
            )
    db.commit()


def _seed_admin(db: Session) -> None:
    if not settings.ADMIN_EMAIL or not settings.ADMIN_PASSWORD:
        return
    email = settings.ADMIN_EMAIL.lower().strip()
    user = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if user is None:
        user = User(
            email=email,
            full_name="MediGuard Administrator",
            password_hash=hash_password(settings.ADMIN_PASSWORD),
            role=UserRole.admin,
            email_verified=True,
            profile=UserProfile(region=settings.DEFAULT_REGION),
        )
        db.add(user)
        logger.info("Created administrator account %s", email)
    elif user.role != UserRole.admin:
        user.role = UserRole.admin
    db.commit()


async def _seed_embeddings(db: Session) -> None:
    """Embed any curated content that has not yet been indexed."""
    indexed_any = False

    diseases = db.execute(
        select(Disease).where(Disease.status == ContentStatus.published)
    ).scalars().all()
    for disease in diseases:
        has_chunks = db.execute(
            select(KnowledgeChunk.id).where(KnowledgeChunk.disease_id == disease.id).limit(1)
        ).scalar_one_or_none()
        if has_chunks:
            continue
        try:
            await ingest_disease(db, disease)
            indexed_any = True
        except AIProviderError as exc:
            logger.warning("Embedding provider unavailable; skipped indexing disease %s (%s)", disease.slug, exc)

    sources_by_title = {item["title"]: item for item in _load("knowledge_sources.json")}
    sources = db.execute(select(KnowledgeSource)).scalars().all()
    for source in sources:
        if source.status != ContentStatus.published:
            continue
        has_chunks = db.execute(
            select(KnowledgeChunk.id).where(KnowledgeChunk.source_id == source.id).limit(1)
        ).scalar_one_or_none()
        if has_chunks:
            continue
        item = sources_by_title.get(source.title)
        if not item:
            continue
        try:
            await ingest_text(db, source, item["content"])
            indexed_any = True
        except AIProviderError as exc:
            logger.warning("Embedding provider unavailable; skipped indexing source %s (%s)", source.title, exc)

    if indexed_any:
        logger.info("Knowledge base indexed")


async def seed_database() -> None:
    with SessionLocal() as db:
        _seed_symptoms(db)
        _seed_diseases(db)
        _seed_knowledge_sources(db)
        _seed_admin(db)
        await _seed_embeddings(db)
