"""Query-time retrieval and citation building."""
from __future__ import annotations

import logging
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.ai.base import AIProviderError
from app.ai.provider import get_provider
from app.core.config import settings
from app.rag.embeddings import LOCAL_EMBEDDING_MODEL, local_embed_one
from app.rag.vector_store import ScoredChunk, search
from app.schemas.chat import SourceRef

logger = logging.getLogger("mediguard.rag.retriever")


@dataclass
class RetrievalResult:
    chunks: list[ScoredChunk]
    embedding_model: str
    note: str | None = None


async def retrieve(db: Session, query: str, *, k: int | None = None) -> RetrievalResult:
    top_k = k or settings.RAG_TOP_K
    note: str | None = None
    try:
        provider = get_provider()
        vectors, model = await provider.embed([query], purpose="query")
        vector = vectors[0]
    except AIProviderError:
        vector, model = local_embed_one(query), LOCAL_EMBEDDING_MODEL
        note = "Embedding provider unavailable; used local lexical retrieval."
        logger.info("Falling back to local embeddings for retrieval")

    chunks = search(db, vector, model, top_k, query_text=query)
    return RetrievalResult(chunks=chunks, embedding_model=model, note=note)


def build_context(chunks: list[ScoredChunk], max_chars: int = 5200) -> tuple[str | None, str | None]:
    if not chunks:
        return None, None
    context_parts: list[str] = []
    titles: list[str] = []
    total = 0
    for item in chunks:
        block = f"[Source: {item.source.title} — {item.source.publisher}]\n{item.chunk.content.strip()}"
        if total + len(block) > max_chars:
            break
        context_parts.append(block)
        total += len(block)
        if item.source.title not in titles:
            titles.append(item.source.title)
    context = "\n\n".join(context_parts) if context_parts else None
    sources_block = "\n".join(f"- {title}" for title in titles) if titles else None
    return context, sources_block


def to_source_refs(chunks: list[ScoredChunk]) -> list[SourceRef]:
    refs: list[SourceRef] = []
    seen: set[str] = set()
    for item in chunks:
        if item.source.url in seen:
            continue
        seen.add(item.source.url)
        snippet = item.chunk.content.strip()
        if len(snippet) > 220:
            snippet = snippet[:217].rsplit(" ", 1)[0] + "…"
        refs.append(
            SourceRef(
                title=item.source.title,
                publisher=item.source.publisher,
                url=item.source.url,
                snippet=snippet,
            )
        )
    return refs
