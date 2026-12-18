"""Test configuration: isolated SQLite database, offline AI, no rate limits."""
from __future__ import annotations

import asyncio
import os
import sys
import uuid
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
TEST_DB = BACKEND_DIR / "test_mediguard.db"

os.environ.update(
    {
        "ENVIRONMENT": "test",
        "DATABASE_URL": f"sqlite:///{TEST_DB}",
        "SECRET_KEY": "test-secret-key-for-mediguard-ai-suite-0123456789",
        "RATE_LIMIT_ENABLED": "false",
        "AI_MODE": "offline",
        "SEED_DEMO_DATA": "false",
        "OCR_ENABLED": "false",
        "UPLOAD_DIR": str(BACKEND_DIR / "storage" / "test-documents"),
        "ADMIN_EMAIL": "admin@mediguard.dev",
        "ADMIN_PASSWORD": "TestAdmin123",
        "BCRYPT_ROUNDS": "4",
    }
)
sys.path.insert(0, str(BACKEND_DIR))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import models  # noqa: E402,F401
from app.data.seed import seed_database  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    TEST_DB.unlink(missing_ok=True)
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    asyncio.run(seed_database())
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


def register_user(client: TestClient, *, email: str | None = None, password: str = "TestPass123") -> dict:
    email = email or f"user-{uuid.uuid4().hex[:10]}@example.com"
    response = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Test User", "email": email, "password": password},
    )
    assert response.status_code == 201, response.text
    payload = response.json()
    return {
        "email": email,
        "password": password,
        "user": payload["user"],
        "access_token": payload["access_token"],
        "refresh_token": payload["refresh_token"],
        "headers": {"Authorization": f"Bearer {payload['access_token']}"},
    }


@pytest.fixture
def user(client):
    return register_user(client)


@pytest.fixture
def admin(client):
    response = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@mediguard.dev", "password": "TestAdmin123"},
    )
    assert response.status_code == 200, response.text
    token = response.json()["access_token"]
    return {"headers": {"Authorization": f"Bearer {token}"}}
