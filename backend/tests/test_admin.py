"""Administrator panel tests."""
from __future__ import annotations

import uuid

from tests.conftest import register_user


def test_admin_stats_requires_admin(client, user):
    assert client.get("/api/v1/admin/stats", headers=user["headers"]).status_code == 403
    response = client.get("/api/v1/admin/stats", headers=admin_headers(client))
    assert response.status_code == 200
    body = response.json()
    assert body["users_total"] >= 1
    assert body["diseases_published"] >= 10
    assert len(body["usage_by_day"]) == 7


def admin_headers(client) -> dict:
    login = client.post(
        "/api/v1/auth/login", json={"email": "admin@mediguard.dev", "password": "TestAdmin123"}
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_admin_cannot_deactivate_self(client):
    headers = admin_headers(client)
    me = client.get("/api/v1/auth/me", headers=headers).json()
    response = client.patch(
        f"/api/v1/admin/users/{me['id']}", headers=headers, json={"is_active": False}
    )
    assert response.status_code == 409


def test_admin_user_management(client):
    headers = admin_headers(client)
    account = register_user(client)
    listing = client.get("/api/v1/admin/users", params={"q": account["email"]}, headers=headers)
    assert listing.status_code == 200
    assert listing.json()["total"] == 1

    target = listing.json()["items"][0]
    deactivate = client.patch(
        f"/api/v1/admin/users/{target['id']}", headers=headers, json={"is_active": False}
    )
    assert deactivate.status_code == 200
    assert deactivate.json()["is_active"] is False
    # Disabled accounts can no longer sign in.
    assert client.post(
        "/api/v1/auth/login", json={"email": account["email"], "password": account["password"]}
    ).status_code == 403


def test_admin_disease_lifecycle_and_publication(client):
    headers = admin_headers(client)
    slug = f"test-condition-{uuid.uuid4().hex[:6]}"
    created = client.post(
        "/api/v1/admin/diseases",
        headers=headers,
        json={
            "slug": slug,
            "name": "Test Condition",
            "category": "General education",
            "summary": "A test-only entry used by the automated test suite.",
            "overview": "This entry exists only to verify the administrator review workflow end to end.",
            "symptoms": ["Test symptom"],
            "risk_factors": ["Test risk"],
            "prevention": ["Test prevention"],
            "treatment_info": "General information only.",
            "when_to_seek_care": ["If symptoms worsen"],
            "status": "draft",
            "references": [
                {"title": "WHO fact sheets", "publisher": "World Health Organization", "url": "https://www.who.int/"}
            ],
        },
    )
    assert created.status_code == 201, created.text
    disease_id = created.json()["id"]
    assert client.get(f"/api/v1/diseases/{slug}").status_code == 404

    published = client.patch(
        f"/api/v1/admin/diseases/{disease_id}", headers=headers, json={"status": "published"}
    )
    assert published.status_code == 200, published.text
    assert published.json()["status"] == "published"
    assert published.json()["reviewed_by"] == "admin@mediguard.dev"

    public = client.get(f"/api/v1/diseases/{slug}")
    assert public.status_code == 200
    assert public.json()["name"] == "Test Condition"

    reindex = client.post(f"/api/v1/admin/diseases/{disease_id}/reindex", headers=headers)
    assert reindex.status_code == 200
    assert reindex.json()["chunks_created"] >= 1


def test_admin_knowledge_source_ingestion(client):
    headers = admin_headers(client)
    response = client.post(
        "/api/v1/admin/knowledge",
        headers=headers,
        json={
            "title": f"Test knowledge {uuid.uuid4().hex[:6]}",
            "publisher": "MediGuard test fixture",
            "url": "https://www.who.int/",
            "license_note": "Test fixture content",
            "content": (
                "Hydration is important for general wellbeing. Most healthy adults can meet their "
                "fluid needs by drinking when thirsty and with meals. People with heart or kidney "
                "conditions may need individual advice about fluid intake from their clinician. "
                "This is general educational information and not personal medical advice."
            ),
        },
    )
    assert response.status_code == 201, response.text
    assert response.json()["chunks_created"] >= 1

    sources = client.get("/api/v1/admin/knowledge", headers=headers)
    assert sources.status_code == 200
    assert any(source["id"] == response.json()["source_id"] for source in sources.json())

    deleted = client.delete(
        f"/api/v1/admin/knowledge/{response.json()['source_id']}", headers=headers
    )
    assert deleted.status_code == 204


def test_feedback_submission_and_resolution(client, user):
    submitted = client.post(
        "/api/v1/feedback",
        headers=user["headers"],
        json={"category": "content", "message": "Please add more references to the asthma page.", "rating": 4},
    )
    assert submitted.status_code == 201, submitted.text
    feedback_id = submitted.json()["id"]

    mine = client.get("/api/v1/feedback/me", headers=user["headers"])
    assert mine.status_code == 200
    assert any(item["id"] == feedback_id for item in mine.json())

    headers = admin_headers(client)
    listed = client.get("/api/v1/admin/feedback", headers=headers)
    assert listed.status_code == 200
    resolved = client.patch(
        f"/api/v1/admin/feedback/{feedback_id}",
        headers=headers,
        json={"resolved": True, "admin_note": "Thanks — references are being reviewed."},
    )
    assert resolved.status_code == 200
    assert resolved.json()["status"] == "resolved"


def test_admin_monitoring_endpoints(client):
    headers = admin_headers(client)
    health = client.get("/api/v1/admin/health", headers=headers)
    assert health.status_code == 200
    assert health.json()["database"] == "ok"
    assert "ai_mode" in health.json()

    assert client.get("/api/v1/admin/error-logs", headers=headers).status_code == 200
    assert client.get("/api/v1/admin/audit-logs", headers=headers).status_code == 200


def test_notifications_and_read_state(client, user):
    listing = client.get("/api/v1/notifications", headers=user["headers"])
    assert listing.status_code == 200
    first = listing.json()["items"][0]
    read = client.post(f"/api/v1/notifications/{first['id']}/read", headers=user["headers"])
    assert read.status_code == 200
    assert read.json()["read_at"] is not None
    marked = client.post("/api/v1/notifications/read-all", headers=user["headers"])
    assert marked.status_code == 200
