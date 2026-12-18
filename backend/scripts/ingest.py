"""Re-index the approved healthcare knowledge base.

Usage (from the backend directory):
    python -m scripts.ingest

Re-chunking and re-embedding is required after changing the embedding provider,
because vectors from different models are never compared.
"""
from __future__ import annotations

import asyncio
import json
import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.core.logging import configure_logging  # noqa: E402
from app.db.session import SessionLocal, init_db  # noqa: E402
from app.models.enums import ContentStatus  # noqa: E402
from app.models.knowledge import Disease, KnowledgeSource  # noqa: E402
from app.rag.ingest import ingest_disease, ingest_text  # noqa: E402

logger = logging.getLogger("mediguard.ingest")


async def main() -> None:
    configure_logging(settings.LOG_LEVEL)
    init_db()
    data_dir = Path(__file__).resolve().parents[1] / "app" / "data"
    sources = json.loads((data_dir / "knowledge_sources.json").read_text(encoding="utf-8"))

    with SessionLocal() as db:
        diseases = db.execute(select(Disease).where(Disease.status == ContentStatus.published)).scalars().all()
        for disease in diseases:
            chunks = await ingest_disease(db, disease)
            logger.info("Indexed disease %s (source %s)", disease.slug, chunks.id)

        for item in sources:
            source = db.execute(
                select(KnowledgeSource).where(KnowledgeSource.title == item["title"])
            ).scalar_one_or_none()
            if source is None:
                source = KnowledgeSource(
                    title=item["title"],
                    publisher=item["publisher"],
                    url=item["url"],
                    license_note=item.get("license_note"),
                    status=ContentStatus.published,
                )
                db.add(source)
                db.flush()
            count = await ingest_text(db, source, item["content"])
            logger.info("Indexed source %s (%d chunks)", source.title, count)

    print("Knowledge base re-indexed successfully.")


if __name__ == "__main__":
    asyncio.run(main())
