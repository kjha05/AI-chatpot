"""MediGuard AI FastAPI application entrypoint."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import api_router
from app.api.v1.health import APP_VERSION
from app.core.config import settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.db.session import init_db
from app.middleware.rate_limit import RateLimitMiddleware
from app.middleware.request_context import RequestContextMiddleware

logger = logging.getLogger("mediguard")


@asynccontextmanager
async def lifespan(_: FastAPI):
    configure_logging(settings.LOG_LEVEL)
    init_db()
    if settings.SEED_DEMO_DATA:
        try:
            from app.data.seed import seed_database

            await seed_database()
        except Exception:  # pragma: no cover - startup must not fail on seed issues
            logger.exception("Database seeding failed")
    for warning in settings.validate_runtime():
        logger.warning("Configuration warning: %s", warning)
    logger.info(
        "MediGuard AI started (environment=%s, ai_mode=%s)",
        settings.ENVIRONMENT,
        settings.resolved_ai_mode(),
    )
    yield
    logger.info("MediGuard AI shutting down")


app = FastAPI(
    title="MediGuard AI API",
    description=(
        "AI-powered healthcare information and assistance platform. All answers are general health "
        "information, not diagnosis or treatment."
    ),
    version=APP_VERSION,
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    expose_headers=["X-Request-ID", "X-RateLimit-Remaining"],
    max_age=600,
)
app.add_middleware(RateLimitMiddleware)
app.add_middleware(RequestContextMiddleware)

register_exception_handlers(app)
app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.get("/", tags=["Meta"])
def root() -> dict:
    return {
        "name": settings.PROJECT_NAME,
        "version": APP_VERSION,
        "docs": "/api/docs",
        "health": f"{settings.API_V1_PREFIX}/health",
        "disclaimer": (
            "MediGuard AI provides general health information for education. It does not diagnose "
            "conditions, prescribe treatment or replace professional medical care."
        ),
    }
