"""Disease library and symptom information tests."""
from __future__ import annotations


def test_disease_library_lists_published_entries(client):
    response = client.get("/api/v1/diseases")
    assert response.status_code == 200
    body = response.json()
    assert body["total"] >= 10
    slugs = [item["slug"] for item in body["items"]]
    assert "hypertension" in slugs
    assert "type-2-diabetes" in slugs


def test_disease_search_and_categories(client):
    search = client.get("/api/v1/diseases", params={"q": "blood pressure"})
    assert search.status_code == 200
    assert any(item["slug"] == "hypertension" for item in search.json()["items"])

    categories = client.get("/api/v1/diseases/categories")
    assert categories.status_code == 200
    names = [item["category"] for item in categories.json()]
    assert "Cardiovascular diseases" in names


def test_disease_detail_includes_verified_references(client):
    response = client.get("/api/v1/diseases/tuberculosis")
    assert response.status_code == 200
    body = response.json()
    assert body["overview"]
    assert body["when_to_seek_care"]
    assert body["references"]
    for reference in body["references"]:
        assert reference["url"].startswith("https://")
        assert reference["publisher"]


def test_unknown_disease_returns_404(client):
    assert client.get("/api/v1/diseases/not-a-real-disease").status_code == 404


def test_symptoms_require_auth(client):
    assert client.get("/api/v1/symptoms").status_code == 401


def test_symptom_catalogue(client, user):
    response = client.get("/api/v1/symptoms", headers=user["headers"])
    assert response.status_code == 200
    slugs = [item["slug"] for item in response.json()]
    assert "fever" in slugs and "chest-pain" in slugs

    filtered = client.get(
        "/api/v1/symptoms", params={"q": "head"}, headers=user["headers"]
    )
    assert filtered.status_code == 200
    assert all("head" in item["name"].lower() for item in filtered.json())


def test_symptom_check_escalates_red_flags(client, user):
    response = client.post(
        "/api/v1/symptoms/check",
        headers=user["headers"],
        json={
            "symptom_slugs": ["chest-pain"],
            "severity": "severe",
            "duration": "today",
            "language": "en",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["urgency"]["level"] == "emergency"
    assert body["urgency"]["emergency_numbers"]["primary"] == "112"
    assert body["red_flags"]
    assert body["disclaimer"]


def test_symptom_check_routine_guidance(client, user):
    response = client.post(
        "/api/v1/symptoms/check",
        headers=user["headers"],
        json={"symptom_slugs": ["fatigue"], "severity": "mild", "duration": "few_days"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["urgency"]["level"] == "routine"
    assert body["urgency"]["next_steps"]
    assert "diagnosis" in body["disclaimer"].lower()


def test_symptom_free_text_detects_emergency(client, user):
    response = client.post(
        "/api/v1/symptoms/check",
        headers=user["headers"],
        json={"symptom_slugs": [], "free_text": "I cannot breathe properly"},
    )
    assert response.status_code == 200
    assert response.json()["urgency"]["level"] == "emergency"
