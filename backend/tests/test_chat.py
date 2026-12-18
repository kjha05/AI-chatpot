"""Chat, retrieval-grounded answers and medical safety escalation tests."""
from __future__ import annotations

from tests.conftest import register_user


def test_chat_requires_auth(client):
    assert client.post("/api/v1/chat", json={"message": "hello"}).status_code == 401


def test_offline_chat_is_labelled_and_grounded(client, user):
    response = client.post(
        "/api/v1/chat",
        headers=user["headers"],
        json={"message": "How can I prevent high blood pressure?", "language": "en"},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["ai_mode"] == "degraded"
    assert body["notice"] and "offline" in body["notice"].lower()
    assistant = body["assistant_message"]
    assert "OFFLINE DEVELOPMENT MODE" in assistant["content"]
    assert assistant["provider"] == "offline-dev"
    assert assistant["grounded"] is True
    assert len(assistant["sources"]) >= 1
    assert assistant["sources"][0]["url"].startswith("http")

    conversation = client.get(
        f"/api/v1/conversations/{body['conversation_id']}", headers=user["headers"]
    )
    assert conversation.status_code == 200
    assert len(conversation.json()["messages"]) == 2


def test_conversation_continues_with_context(client, user):
    first = client.post(
        "/api/v1/chat",
        headers=user["headers"],
        json={"message": "Tell me about asthma triggers", "language": "en"},
    ).json()
    second = client.post(
        "/api/v1/chat",
        headers=user["headers"],
        json={
            "message": "What about exercise?",
            "conversation_id": first["conversation_id"],
            "language": "en",
        },
    )
    assert second.status_code == 200
    detail = client.get(
        f"/api/v1/conversations/{first['conversation_id']}", headers=user["headers"]
    ).json()
    assert len(detail["messages"]) == 4


def test_emergency_message_stops_normal_answer(client, user):
    response = client.post(
        "/api/v1/chat",
        headers=user["headers"],
        json={"message": "I have crushing chest pain and cannot breathe"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["safety"]["level"] == "emergency"
    assert "112" in body["assistant_message"]["content"]
    assert body["assistant_message"]["safety_level"] == "emergency"
    assert body["assistant_message"]["provider"] is None
    assert "emergency" in body["notice"].lower()


def test_hindi_emergency_message(client, user):
    response = client.post(
        "/api/v1/chat",
        headers=user["headers"],
        json={"message": "मुझे सीने में दर्द है", "language": "hi"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["safety"]["level"] == "emergency"
    assert "112" in body["assistant_message"]["content"]


def test_conversations_are_private(client):
    owner = register_user(client)
    other = register_user(client)
    created = client.post(
        "/api/v1/chat", headers=owner["headers"], json={"message": "Tell me about migraine"}
    ).json()
    assert client.get(
        f"/api/v1/conversations/{created['conversation_id']}", headers=other["headers"]
    ).status_code == 404
    assert client.delete(
        f"/api/v1/conversations/{created['conversation_id']}", headers=other["headers"]
    ).status_code == 404


def test_conversation_list_and_delete(client, user):
    created = client.post(
        "/api/v1/chat", headers=user["headers"], json={"message": "What is anaemia?"}
    ).json()
    listing = client.get("/api/v1/conversations", headers=user["headers"])
    assert listing.status_code == 200
    ids = [item["id"] for item in listing.json()["items"]]
    assert created["conversation_id"] in ids

    rename = client.patch(
        f"/api/v1/conversations/{created['conversation_id']}?title=Anaemia%20notes",
        headers=user["headers"],
    )
    assert rename.status_code == 200
    assert rename.json()["title"] == "Anaemia notes"

    delete = client.delete(f"/api/v1/conversations/{created['conversation_id']}", headers=user["headers"])
    assert delete.status_code == 204
    assert client.get(
        f"/api/v1/conversations/{created['conversation_id']}", headers=user["headers"]
    ).status_code == 404


def test_chat_status_reports_provider(client):
    response = client.get("/api/v1/chat/status")
    assert response.status_code == 200
    assert response.json()["mode"] == "degraded"
    assert response.json()["configured"] is False
