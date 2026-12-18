"""Health and readiness endpoints."""
from __future__ import annotations

import logging
import time
from pathlib import Path

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.ai.provider import ai_status
from app.core.config import settings
from app.db.session import get_db
from app.services.document_service import ocr_available, ocr_status_message, storage_root

router = APIRouter(prefix="/health", tags=["Health"])
logger = logging.getLogger("mediguard.health")
STARTED_AT = time.time()
APP_VERSION = "1.0.0"


@router.get("")
def health(db: Session = Depends(get_db)) -> dict:
    database_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:  # pragma: no cover - database outage
        logger.exception("Database health check failed")
        database_status = "error"
    uploads_writable = True
    try:
        probe = storage_root() / ".write-test"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink(missing_ok=True)
    except OSError:  # pragma: no cover - read-only volume
        uploads_writable = False
    status_value = "ok" if database_status == "ok" else "degraded"
    return {
        "status": status_value,
        "version": APP_VERSION,
        "environment": settings.ENVIRONMENT,
        "uptime_seconds": round(time.time() - STARTED_AT, 1),
        "checks": {
            "database": database_status,
            "ai": ai_status(),
            "ocr": {"available": ocr_available(), "message": ocr_status_message()},
            "uploads": {"writable": uploads_writable, "directory": str(Path(settings.UPLOAD_DIR))},
        },
        "warnings": settings.validate_runtime(),
    }


@router.get("/ready")
def ready(db: Session = Depends(get_db)) -> dict:
    db.execute(text("SELECT 1"))
    return {"status": "ready"}
