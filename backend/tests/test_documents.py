"""Medical document analyzer tests (upload, extraction, confirmation, isolation)."""
from __future__ import annotations

import fitz
import pytest

from app.services.document_service import parse_lab_values
from tests.conftest import register_user


def make_report_pdf() -> bytes:
    document = fitz.open()
    page = document.new_page()
    page.insert_text((72, 72), "Complete Blood Count Report", fontsize=13)
    page.insert_text((72, 100), "Hemoglobin 13.5 g/dL 12.0 - 16.0", fontsize=11)
    page.insert_text((72, 120), "WBC 7500 /uL 4000 - 11000", fontsize=11)
    data = document.tobytes()
    document.close()
    return data


@pytest.fixture
def uploaded_document(client, user):
    response = client.post(
        "/api/v1/documents",
        headers=user["headers"],
        files={"file": ("blood-report.pdf", make_report_pdf(), "application/pdf")},
        data={"title": "Blood report", "ai_consent": "true"},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_report_header_dates_are_not_read_as_measurements():
    """A "Date: 2026-12-09" header must not become a lab value flagged high."""
    values = parse_lab_values(
        "Patient: Test User\nDate: 2026-12-09\nHemoglobin 13.5 g/dL 12.0 - 16.0"
    )
    names = [value["test_name"] for value in values]
    assert "Date" not in names
    assert "Patient" not in names
    assert any("Hemoglobin" in name for name in names)


def test_pdf_upload_extracts_text_and_lab_values(uploaded_document):
    document = uploaded_document
    assert document["status"] == "ready"
    assert document["mime_type"] == "application/pdf"
    assert "Hemoglobin" in document["extracted_text"]
    names = [value["test_name"] for value in document["lab_values"]]
    assert any("Hemoglobin" in name for name in names)
    hemoglobin = next(value for value in document["lab_values"] if "Hemoglobin" in value["test_name"])
    assert hemoglobin["reference_range"] == "12.0 - 16.0"
    assert hemoglobin["flag"] == "normal"
    assert hemoglobin["confirmed"] is False


def test_download_returns_original_file(client, user, uploaded_document):
    response = client.get(f"/api/v1/documents/{uploaded_document['id']}/file", headers=user["headers"])
    assert response.status_code == 200
    assert response.content.startswith(b"%PDF")


def test_confirm_values_creates_health_record(client, user, uploaded_document):
    confirm = client.post(
        f"/api/v1/documents/{uploaded_document['id']}/confirm-values",
        headers=user["headers"],
        json={
            "confirmed": True,
            "values": [
                {
                    "test_name": "Hemoglobin",
                    "raw_value": "13.5",
                    "unit": "g/dL",
                    "reference_range": "12.0 - 16.0",
                }
            ],
        },
    )
    assert confirm.status_code == 200, confirm.text
    assert any(value["confirmed"] for value in confirm.json()["lab_values"])

    records = client.get("/api/v1/health-records", headers=user["headers"])
    assert records.status_code == 200
    assert records.json()["total"] >= 1
    assert any(record["document_id"] == uploaded_document["id"] for record in records.json()["items"])


def test_confirmation_requires_explicit_consent(client, user, uploaded_document):
    response = client.post(
        f"/api/v1/documents/{uploaded_document['id']}/confirm-values",
        headers=user["headers"],
        json={"confirmed": False, "values": [{"test_name": "WBC", "raw_value": "7500"}]},
    )
    assert response.status_code == 422


def test_rejects_disallowed_file_type(client, user):
    response = client.post(
        "/api/v1/documents",
        headers=user["headers"],
        files={"file": ("notes.txt", b"just text", "text/plain")},
    )
    assert response.status_code == 422


def test_rejects_spoofed_file_content(client, user):
    response = client.post(
        "/api/v1/documents",
        headers=user["headers"],
        files={"file": ("fake.pdf", b"this is not a pdf", "application/pdf")},
    )
    assert response.status_code == 422


def test_documents_are_private_to_owner(client, uploaded_document):
    other = register_user(client)
    assert client.get(
        f"/api/v1/documents/{uploaded_document['id']}", headers=other["headers"]
    ).status_code == 404
    assert client.get(
        f"/api/v1/documents/{uploaded_document['id']}/file", headers=other["headers"]
    ).status_code == 404
    assert client.delete(
        f"/api/v1/documents/{uploaded_document['id']}", headers=other["headers"]
    ).status_code == 404


def test_delete_document(client, user, uploaded_document):
    response = client.delete(f"/api/v1/documents/{uploaded_document['id']}", headers=user["headers"])
    assert response.status_code == 204
    assert client.get(
        f"/api/v1/documents/{uploaded_document['id']}", headers=user["headers"]
    ).status_code == 404


def test_rename_document(client, user, uploaded_document):
    response = client.patch(
        f"/api/v1/documents/{uploaded_document['id']}",
        headers=user["headers"],
        json={"title": "Annual blood work"},
    )
    assert response.status_code == 200
    assert response.json()["title"] == "Annual blood work"


def test_explain_term_uses_curated_or_labelled_provider(client, user):
    response = client.post(
        "/api/v1/documents/explain-term",
        headers=user["headers"],
        json={"term": "haemoglobin"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["explanation"]
    assert body["mode"] in {"live", "degraded", "unavailable"}


def test_health_record_crud(client, user):
    created = client.post(
        "/api/v1/health-records",
        headers=user["headers"],
        json={"title": "Blood pressure log", "category": "note", "notes": "120/80 at home"},
    )
    assert created.status_code == 201, created.text
    record_id = created.json()["id"]

    updated = client.patch(
        f"/api/v1/health-records/{record_id}",
        headers=user["headers"],
        json={"notes": "125/82 at home"},
    )
    assert updated.status_code == 200
    assert updated.json()["notes"] == "125/82 at home"

    assert client.delete(f"/api/v1/health-records/{record_id}", headers=user["headers"]).status_code == 204
