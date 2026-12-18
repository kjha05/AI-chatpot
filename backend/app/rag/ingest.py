"""Knowledge-base ingestion: clean, chunk, embed and index approved content."""
from __future__ import annotations

import logging

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.ai.provider import get_provider
from app.core.errors import ValidationAppError
from app.models.knowledge import Disease, KnowledgeChunk, KnowledgeSource
from app.rag.chunking import chunk_text
from app.rag.vector_store import store_embeddings

logger = logging.getLogger("mediguard.rag.ingest")

MAX_SOURCE_CHARS = 60_000


def disease_to_text(disease: Disease) -> str:
    parts = [
        f"{disease.name}",
        f"Category: {disease.category}",
        f"Summary: {disease.summary}",
        f"Overview: {disease.overview}",
        "Common symptoms: " + "; ".join(disease.symptoms or []),
        "Risk factors: " + "; ".join(disease.risk_factors or []),
        "Prevention: " + "; ".join(disease.prevention or []),
        "General treatment information: " + (disease.treatment_info or ""),
        "When to seek medical attention: " + "; ".join(disease.when_to_seek_care or []),
    ]
    if disease.references:
        parts.append(
            "References: "
            + "; ".join(f"{ref.title} ({ref.publisher})" for ref in disease.references)
        )
    return "\n".join(part for part in parts if part and part.strip())


async def ingest_text(
    db: Session,
    source: KnowledgeSource,
    text: str,
    *,
    disease_id: str | None = None,
) -> int:
    if len(text) > MAX_SOURCE_CHARS:
        text = text[:MAX_SOURCE_CHARS]
    pieces = chunk_text(text)
    if not pieces:
        raise ValidationAppError("The supplied content produced no usable text chunks.")

    db.execute(delete(KnowledgeChunk).where(KnowledgeChunk.source_id == source.id))
    db.flush()

    provider = get_provider()
    vectors, model = await provider.embed(pieces, purpose="document")
    if len(vectors) != len(pieces):
        raise ValidationAppError("Embedding provider returned an unexpected number of vectors.")

    chunks = [
        KnowledgeChunk(
            source_id=source.id,
            disease_id=disease_id,
            chunk_index=index,
            content=piece,
        )
        for index, piece in enumerate(pieces)
    ]
    db.add_all(chunks)
    db.flush()
    store_embeddings(db, chunks, vectors, model)
    db.commit()
    logger.info("Ingested %d chunks for source %s using %s", len(chunks), source.id, model)
    return len(chunks)


async def ingest_disease(db: Session, disease: Disease) -> KnowledgeSource:
    """Create or refresh the knowledge source that mirrors a published disease entry."""
    source = (
        db.query(KnowledgeSource)
        .filter(KnowledgeSource.title == f"{disease.name} — MediGuard curated summary")
        .one_or_none()
    )
    primary_ref = disease.references[0] if disease.references else None
    if source is None:
        source = KnowledgeSource(
            title=f"{disease.name} — MediGuard curated summary",
            publisher=primary_ref.publisher if primary_ref else "MediGuard AI",
            url=primary_ref.url if primary_ref else "https://www.who.int/",
            license_note="Editorially summarised from the references listed on the disease page.",
        )
        db.add(source)
        db.flush()
    await ingest_text(db, source, disease_to_text(disease), disease_id=disease.id)
    return source
