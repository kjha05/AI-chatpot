"""Database engine and session management."""
from __future__ import annotations

import logging
from collections.abc import Generator
from pathlib import Path

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings

logger = logging.getLogger("mediguard.db")

if settings.is_sqlite:
    db_path = settings.DATABASE_URL.replace("sqlite:///", "", 1)
    if db_path and db_path != ":memory:":
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)

engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
    future=True,
    connect_args={"check_same_thread": False} if settings.is_sqlite else {},
)

if settings.is_sqlite:

    @event.listens_for(engine, "connect")
    def _sqlite_pragmas(dbapi_connection, _):  # pragma: no cover - driver callback
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create tables for SQLite development/test runs.

    PostgreSQL deployments use Alembic (`alembic upgrade head`) so that
    migrations and the pgvector extension/indexes are applied properly.
    """
    from app.db.base import Base
    from app import models  # noqa: F401  (register models)

    if settings.is_sqlite:
        Base.metadata.create_all(bind=engine)
        logger.info("SQLite schema ensured (%d tables)", len(Base.metadata.tables))
    else:
        logger.info("PostgreSQL detected: run 'alembic upgrade head' to apply migrations")
