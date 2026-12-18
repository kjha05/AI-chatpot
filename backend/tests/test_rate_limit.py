"""Rate limiting tests: session reads must not use the strict auth bucket."""
from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import settings
from app.middleware.rate_limit import RateLimitMiddleware

AUTH_LIMIT = 1
API_LIMIT = 5


@pytest.fixture
def limited_client(monkeypatch):
    """Small app with the real middleware and a tiny strict-auth limit."""
    monkeypatch.setattr(settings, "RATE_LIMIT_ENABLED", True)
    monkeypatch.setattr(settings, "AUTH_RATE_LIMIT_PER_MINUTE", AUTH_LIMIT)
    monkeypatch.setattr(settings, "API_RATE_LIMIT_PER_MINUTE", API_LIMIT)

    app = FastAPI()
    app.add_middleware(RateLimitMiddleware)

    @app.get("/api/v1/auth/me")
    def me():
        return {"id": "current-user"}

    @app.get("/api/v1/auth/sessions")
    def sessions():
        return []

    @app.post("/api/v1/auth/login")
    def login():
        return {"access_token": "token"}

    with TestClient(app) as client:
        yield client


def test_session_reads_use_api_bucket(limited_client):
    # Several /auth/me calls in a row must never hit the strict auth limit,
    # even though that limit is far smaller than the API limit.
    for _ in range(3):
        response = limited_client.get("/api/v1/auth/me")
        assert response.status_code == 200, response.text
        assert response.headers["X-RateLimit-Limit"] == str(API_LIMIT)

    # The session list is a session read too.
    sessions = limited_client.get("/api/v1/auth/sessions")
    assert sessions.status_code == 200, sessions.text
    assert sessions.headers["X-RateLimit-Limit"] == str(API_LIMIT)


def test_session_reads_do_not_consume_auth_bucket(limited_client):
    # Exhaust the API budget with /auth/me reads, then confirm the strict auth
    # bucket still allows its own first login attempt.
    for _ in range(API_LIMIT):
        assert limited_client.get("/api/v1/auth/me").status_code == 200

    login = limited_client.post("/api/v1/auth/login")
    assert login.status_code == 200, login.text
    assert login.headers["X-RateLimit-Limit"] == str(AUTH_LIMIT)


def test_sensitive_auth_routes_still_use_strict_bucket(limited_client):
    first = limited_client.post("/api/v1/auth/login")
    assert first.status_code == 200
    assert first.headers["X-RateLimit-Limit"] == str(AUTH_LIMIT)

    second = limited_client.post("/api/v1/auth/login")
    assert second.status_code == 429
    assert second.json()["error"]["code"] == "rate_limited"
    assert int(second.headers["Retry-After"]) >= 1
