"""Authentication, session and authorisation tests."""
from __future__ import annotations

from tests.conftest import register_user


def test_health_endpoint(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["checks"]["database"] == "ok"


def test_register_login_and_me(client):
    account = register_user(client)
    me = client.get("/api/v1/auth/me", headers=account["headers"])
    assert me.status_code == 200
    assert me.json()["email"] == account["email"]
    assert me.json()["profile"]["language"] == "en"

    login = client.post(
        "/api/v1/auth/login", json={"email": account["email"], "password": account["password"]}
    )
    assert login.status_code == 200
    assert login.json()["access_token"]


def test_duplicate_email_is_rejected(client):
    account = register_user(client)
    response = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Copy Cat", "email": account["email"], "password": "TestPass123"},
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "conflict"


def test_weak_password_is_rejected(client):
    response = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Weak Pass", "email": "weak@example.com", "password": "short"},
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"


def test_wrong_password_is_generic(client):
    account = register_user(client)
    response = client.post(
        "/api/v1/auth/login", json={"email": account["email"], "password": "WrongPass123"}
    )
    assert response.status_code == 401
    assert "incorrect" in response.json()["error"]["message"].lower()


def test_protected_route_requires_token(client):
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/conversations").status_code == 401
    assert client.get("/api/v1/documents").status_code == 401


def test_admin_route_forbidden_for_regular_user(client, user):
    response = client.get("/api/v1/admin/stats", headers=user["headers"])
    assert response.status_code == 403


def test_refresh_rotation_and_reuse_detection(client):
    account = register_user(client)
    first = client.post("/api/v1/auth/refresh", json={"refresh_token": account["refresh_token"]})
    assert first.status_code == 200
    new_refresh = first.json()["refresh_token"]
    assert new_refresh != account["refresh_token"]

    # Replaying the rotated token must fail and end every session.
    replay = client.post("/api/v1/auth/refresh", json={"refresh_token": account["refresh_token"]})
    assert replay.status_code == 401
    after = client.post("/api/v1/auth/refresh", json={"refresh_token": new_refresh})
    assert after.status_code == 401


def test_logout_revokes_session(client):
    account = register_user(client)
    logout = client.post(
        "/api/v1/auth/logout",
        headers=account["headers"],
        json={"refresh_token": account["refresh_token"]},
    )
    assert logout.status_code == 200
    refresh = client.post("/api/v1/auth/refresh", json={"refresh_token": account["refresh_token"]})
    assert refresh.status_code == 401


def test_password_reset_flow(client):
    account = register_user(client)
    forgot = client.post("/api/v1/auth/forgot-password", json={"email": account["email"]})
    assert forgot.status_code == 200
    token = forgot.json()["dev_reset_token"]
    assert token

    reset = client.post(
        "/api/v1/auth/reset-password", json={"token": token, "new_password": "NewPass12345"}
    )
    assert reset.status_code == 200, reset.text

    assert client.post(
        "/api/v1/auth/login", json={"email": account["email"], "password": account["password"]}
    ).status_code == 401
    assert client.post(
        "/api/v1/auth/login", json={"email": account["email"], "password": "NewPass12345"}
    ).status_code == 200

    # Tokens are single-use.
    assert client.post(
        "/api/v1/auth/reset-password", json={"token": token, "new_password": "Another12345"}
    ).status_code == 401


def test_forgot_password_does_not_reveal_accounts(client):
    response = client.post("/api/v1/auth/forgot-password", json={"email": "nobody@example.com"})
    assert response.status_code == 200
    assert response.json()["dev_reset_token"] is None


def test_change_password_and_session_list(client):
    account = register_user(client)
    sessions = client.get("/api/v1/auth/sessions", headers=account["headers"])
    assert sessions.status_code == 200
    assert len(sessions.json()) >= 1
    assert any(item["current"] for item in sessions.json())

    change = client.post(
        "/api/v1/auth/change-password",
        headers=account["headers"],
        json={"current_password": account["password"], "new_password": "Changed12345"},
    )
    assert change.status_code == 200
    assert client.post(
        "/api/v1/auth/login", json={"email": account["email"], "password": "Changed12345"}
    ).status_code == 200


def test_profile_update_and_export(client, user):
    update = client.patch(
        "/api/v1/users/me/profile",
        headers=user["headers"],
        json={"language": "hi", "theme": "dark", "region": "US", "full_name": "Testing Person"},
    )
    assert update.status_code == 200
    body = update.json()
    assert body["profile"]["language"] == "hi"
    assert body["profile"]["theme"] == "dark"
    assert body["full_name"] == "Testing Person"

    export = client.get("/api/v1/users/me/export", headers=user["headers"])
    assert export.status_code == 200
    data = export.json()
    assert data["account"]["email"] == user["email"]
    assert "conversations" in data and "documents" in data
