"""Vector persistence and similarity search.

Embeddings live in a portable JSON column. On PostgreSQL the Alembic migration
adds a pgvector column plus an HNSW cosine index; when that column is available
we search with the SQL `<=>` operator, otherwise we score vectors in-process
with numpy. Both paths filter on the embedding model so vectors from different
models are never compared.

The local development embedding provider is a hashed lexical model: its cosine
scores are useful for ranking but weak at separating related topics (two medical
texts can share plenty of common vocabulary). For that model we add a lexical
overlap signal and require at least one meaningful query term to occur in the
chunk or source title, so an unrelated source is never cited just because its
vector happens to point in a similar direction.
"""
from __future__ import annotations

import json
import logging
import re
from dataclasses import dataclass

import numpy as np
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models.enums import ContentStatus
from app.models.knowledge import KnowledgeChunk, KnowledgeSource
from app.rag.embeddings import LOCAL_EMBEDDING_MODEL, cosine_scores

logger = logging.getLogger("mediguard.rag.vector_store")

MIN_SCORE = 0.05
# Cosine similarity floor for models whose scores are on a different scale.
MIN_SEMANTIC_SCORE = 0.30
HYBRID_MIN_SCORE = 0.14
HYBRID_WEIGHT = 0.55

_STOPWORDS = {
    "a", "about", "after", "all", "also", "am", "an", "and", "any", "are", "as", "at", "be", "been",
    "before", "being", "but", "by", "can", "could", "did", "do", "does", "doing", "done", "for", "from",
    "get", "had", "has", "have", "having", "he", "her", "here", "him", "his", "how", "i", "if", "in",
    "into", "is", "it", "its", "just", "know", "like", "may", "me", "might", "more", "most", "my",
    "need", "no", "not", "of", "on", "or", "other", "our", "out", "please", "should", "so", "some",
    "such", "tell", "than", "that", "the", "their", "them", "then", "there", "these", "they", "this",
    "those", "to", "too", "up", "us", "very", "was", "we", "were", "what", "when", "where", "which",
    "while", "who", "why", "will", "with", "would", "you", "your", "common", "commonly", "usually",
    "symptom", "symptoms", "sign", "signs", "cause", "causes", "treat", "treatment", "information",
    "feel", "feeling", "feelings", "time", "times", "day", "days", "week", "weeks", "month",
    "months", "year", "years", "today", "lately", "recently", "always", "want", "make", "take",
    "going", "way", "work", "thing", "things", "lot", "many", "much", "really", "help", "body",
    "patient", "patients", "doctor", "doctors", "people", "person", "health", "medical",
}

_TOKEN_RE = re.compile(r"[a-z0-9]+")

# Light normalisation for everyday variants of the same medical concept, so a
# plain-language query still matches the curated vocabulary used in content.
_SYNONYMS = {
    "anxious": "anxiety",
    "anxieties": "anxiety",
    "worried": "worry",
    "worries": "worry",
    "flu": "influenza",
    "stressed": "stress",
    "depressed": "depression",
    "sugar": "glucose",
    "bp": "blood pressure",
}


@dataclass
class ScoredChunk:
    chunk: KnowledgeChunk
    source: KnowledgeSource
    score: float


def _is_postgres(db: Session) -> bool:
    bind = db.get_bind()
    return bind is not None and bind.dialect.name == "postgresql"


def _tokens(value: str) -> list[str]:
    words = []
    for raw in _TOKEN_RE.findall(value.lower()):
        if len(raw) < 3 or raw in _STOPWORDS:
            continue
        raw = _SYNONYMS.get(raw, raw)
        if len(raw) > 4 and raw.endswith("s") and not raw.endswith("ss"):
            raw = raw[:-1]
        words.extend(raw.split())
    return words


def lexical_overlap(query_text: str | None, content: str, title: str) -> float:
    """Fraction of meaningful query terms present in the chunk or its title."""
    if not query_text:
        return 0.0
    query_terms = set(_tokens(query_text))
    if not query_terms:
        return 0.0
    document_terms = set(_tokens(f"{title} {content}"))
    return len(query_terms & document_terms) / len(query_terms)


def store_embeddings(
    db: Session,
    chunks: list[KnowledgeChunk],
    vectors: list[list[float]],
    model: str,
) -> None:
    for chunk, vector in zip(chunks, vectors, strict=False):
        chunk.embedding = vector
        chunk.embedding_model = model
        chunk.embedding_dim = len(vector)
    db.flush()

    if _is_postgres(db) and vectors:
        try:
            with db.begin_nested():
                for chunk, vector in zip(chunks, vectors, strict=False):
                    payload = "[" + ",".join(f"{value:.7f}" for value in vector) + "]"
                    db.execute(
                        text("UPDATE knowledge_chunks SET embedding_vec = CAST(:vec AS vector) WHERE id = :id"),
                        {"vec": payload, "id": chunk.id},
                    )
        except Exception:  # pragma: no cover - depends on optional pgvector column
            logger.warning("pgvector column unavailable; JSON embeddings remain usable", exc_info=True)


def _load_published(db: Session, model: str) -> list[tuple[KnowledgeChunk, KnowledgeSource]]:
    rows = db.execute(
        select(KnowledgeChunk, KnowledgeSource)
        .join(KnowledgeSource, KnowledgeChunk.source_id == KnowledgeSource.id)
        .where(
            KnowledgeSource.status == ContentStatus.published,
            KnowledgeChunk.embedding.is_not(None),
            KnowledgeChunk.embedding_model == model,
        )
    ).all()
    return [(row[0], row[1]) for row in rows]


def _pgvector_search(db: Session, query_vector: list[float], model: str, k: int) -> list[ScoredChunk]:
    payload = "[" + ",".join(f"{value:.7f}" for value in query_vector) + "]"
    rows = db.execute(
        text(
            """
            SELECT c.id AS chunk_id, 1 - (c.embedding_vec <=> CAST(:q AS vector)) AS score
            FROM knowledge_chunks c
            JOIN knowledge_sources s ON s.id = c.source_id
            WHERE c.embedding_vec IS NOT NULL
              AND c.embedding_model = :model
              AND c.embedding_dim = :dim
              AND s.status = 'published'
            ORDER BY c.embedding_vec <=> CAST(:q AS vector)
            LIMIT :k
            """
        ),
        {"q": payload, "model": model, "dim": len(query_vector), "k": k},
    ).mappings().all()
    if not rows:
        return []
    ids = [row["chunk_id"] for row in rows]
    scores = {row["chunk_id"]: float(row["score"]) for row in rows}
    pairs = db.execute(
        select(KnowledgeChunk, KnowledgeSource)
        .join(KnowledgeSource, KnowledgeChunk.source_id == KnowledgeSource.id)
        .where(KnowledgeChunk.id.in_(ids))
    ).all()
    results = [
        ScoredChunk(chunk=chunk, source=source, score=scores.get(chunk.id, 0.0))
        for chunk, source in pairs
    ]
    return sorted(results, key=lambda item: item.score, reverse=True)


def _cosine_candidates(
    db: Session, query_vector: list[float], model: str, limit: int
) -> list[ScoredChunk]:
    pairs = _load_published(db, model)
    if not pairs:
        return []
    valid: list[tuple[KnowledgeChunk, KnowledgeSource]] = []
    matrix_rows: list[list[float]] = []
    query_dim = len(query_vector)
    for chunk, source in pairs:
        embedding = chunk.embedding if isinstance(chunk.embedding, list) else json.loads(chunk.embedding or "[]")
        if len(embedding) != query_dim:
            continue
        valid.append((chunk, source))
        matrix_rows.append(embedding)
    if not valid:
        return []
    scores = cosine_scores(query_vector, np.asarray(matrix_rows, dtype=np.float32))
    ranked = sorted(range(len(valid)), key=lambda i: float(scores[i]), reverse=True)[:limit]
    return [
        ScoredChunk(chunk=valid[i][0], source=valid[i][1], score=float(scores[i]))
        for i in ranked
    ]


def _score_candidates(
    candidates: list[ScoredChunk], query_text: str | None, k: int
) -> list[ScoredChunk]:
    uses_local_model = bool(candidates) and candidates[0].chunk.embedding_model == LOCAL_EMBEDDING_MODEL
    scored: list[ScoredChunk] = []
    for item in candidates:
        content = item.chunk.content or ""
        title = item.source.title or ""
        if uses_local_model:
            overlap = lexical_overlap(query_text, content, title)
            if overlap <= 0:
                continue
            combined = HYBRID_WEIGHT * item.score + (1 - HYBRID_WEIGHT) * overlap
            if combined < HYBRID_MIN_SCORE:
                continue
            scored.append(ScoredChunk(chunk=item.chunk, source=item.source, score=combined))
        else:
            if item.score < MIN_SEMANTIC_SCORE:
                continue
            scored.append(item)
    return sorted(scored, key=lambda item: item.score, reverse=True)[:k]


def search(
    db: Session,
    query_vector: list[float],
    model: str,
    k: int = 4,
    query_text: str | None = None,
) -> list[ScoredChunk]:
    if model == LOCAL_EMBEDDING_MODEL:
        # The lexical signal can promote a chunk whose cosine rank is low, so
        # score every published chunk instead of only the cosine top-slice.
        candidates = _cosine_candidates(db, query_vector, model, 10**6)
        return _score_candidates(candidates, query_text, k)

    candidates: list[ScoredChunk] = []
    if _is_postgres(db):
        try:
            candidates = _pgvector_search(db, query_vector, model, max(k * 4, 20))
        except Exception:  # pragma: no cover - graceful fallback when pgvector is absent
            db.rollback()
            logger.warning("pgvector search unavailable, using in-process cosine scoring")
    if not candidates:
        candidates = _cosine_candidates(db, query_vector, model, max(k * 4, 20))
    if not candidates:
        return []
    results = [item for item in candidates if item.score >= MIN_SCORE]
    return sorted(results, key=lambda item: item.score, reverse=True)[:k]
