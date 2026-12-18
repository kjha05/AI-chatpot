"""Medical document analyzer routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, Query, Request, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import client_meta, get_current_user, pagination
from app.core.config import settings
from app.core.errors import NotFoundError, ValidationAppError
from app.db.session import get_db
from app.models.document import DocumentLabValue, HealthRecord, UploadedDocument
from app.models.enums import DocumentStatus, HealthRecordCategory, LabFlag
from app.models.user import User
from app.schemas.common import Page
from app.schemas.document import (
    ConfirmLabValuesRequest,
    DocumentDetail,
    DocumentExplanationRequest,
    DocumentExplanationResponse,
    DocumentResponse,
    DocumentUpdateRequest,
    LabValueResponse,
)
from app.services import document_service
from app.services.notifications import notify

router = APIRouter(prefix="/documents", tags=["Document Analyzer"])


def _detail(document: UploadedDocument) -> DocumentDetail:
    return DocumentDetail(
        id=document.id,
        title=document.title,
        original_filename=document.original_filename,
        mime_type=document.mime_type,
        size_bytes=document.size_bytes,
        status=document.status.value,
        ocr_used=document.ocr_used,
        page_count=document.page_count,
        ai_processing_consented=document.ai_processing_consented,
        processing_error=document.processing_error,
        created_at=document.created_at,
        updated_at=document.updated_at,
        lab_value_count=len(document.lab_values),
        extracted_text=document.extracted_text,
        lab_values=[LabValueResponse.model_validate(value) for value in document.lab_values],
    )


def _owned(db: Session, user: User, document_id: str) -> UploadedDocument:
    document = db.get(UploadedDocument, document_id)
    if document is None or document.user_id != user.id:
        raise NotFoundError("Document not found.")
    return document


@router.get("", response_model=Page[DocumentResponse])
def list_documents(
    q: str | None = Query(default=None, max_length=120),
    status_filter: str | None = Query(default=None, alias="status"),
    page_params: dict = Depends(pagination),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[DocumentResponse]:
    query = select(UploadedDocument).where(UploadedDocument.user_id == user.id)
    count_query = select(func.count(UploadedDocument.id)).where(UploadedDocument.user_id == user.id)
    if q:
        pattern = f"%{q.strip()}%"
        condition = or_(UploadedDocument.title.ilike(pattern), UploadedDocument.original_filename.ilike(pattern))
        query = query.where(condition)
        count_query = count_query.where(condition)
    if status_filter:
        try:
            doc_status = DocumentStatus(status_filter)
        except ValueError as exc:
            raise ValidationAppError("Unknown document status filter.") from exc
        query = query.where(UploadedDocument.status == doc_status)
        count_query = count_query.where(UploadedDocument.status == doc_status)

    total = int(db.execute(count_query).scalar_one())
    documents = db.execute(
        query.order_by(UploadedDocument.created_at.desc())
        .offset(page_params["offset"])
        .limit(page_params["page_size"])
    ).scalars().all()
    items = [
        DocumentResponse(
            id=document.id,
            title=document.title,
            original_filename=document.original_filename,
            mime_type=document.mime_type,
            size_bytes=document.size_bytes,
            status=document.status.value,
            ocr_used=document.ocr_used,
            page_count=document.page_count,
            ai_processing_consented=document.ai_processing_consented,
            processing_error=document.processing_error,
            created_at=document.created_at,
            updated_at=document.updated_at,
            lab_value_count=len(document.lab_values),
        )
        for document in documents
    ]
    return Page.build(items, total, page_params["page"], page_params["page_size"])


@router.post("", response_model=DocumentDetail, status_code=status.HTTP_201_CREATED)
def upload_document(
    request: Request,
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    ai_consent: bool = Form(default=False),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetail:
    data = file.file.read()
    document = document_service.save_upload(
        db,
        user,
        filename=file.filename or "document",
        content_type=file.content_type,
        data=data,
        title=title,
        ai_consent=ai_consent,
        meta=client_meta(request),
    )
    db.refresh(document)
    return _detail(document)


@router.post("/explain-term", response_model=DocumentExplanationResponse)
async def explain_term(
    payload: DocumentExplanationRequest,
    user: User = Depends(get_current_user),
) -> DocumentExplanationResponse:
    language = user.profile.language.value if user.profile else "en"
    explanation, mode, notice = await document_service.explain_term(payload.term, language)
    return DocumentExplanationResponse(
        term=payload.term,
        explanation=explanation,
        mode="live" if mode == "live" else ("degraded" if mode == "degraded" else "unavailable"),
        notice=notice,
    )


@router.get("/ocr-status")
def ocr_status(user: User = Depends(get_current_user)) -> dict:
    return {
        "ocr_enabled": settings.OCR_ENABLED,
        "ocr_available": document_service.ocr_available(),
        "message": document_service.ocr_status_message(),
        "max_upload_mb": settings.MAX_UPLOAD_MB,
    }


@router.get("/{document_id}", response_model=DocumentDetail)
def get_document(
    document_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetail:
    return _detail(_owned(db, user, document_id))


@router.get("/{document_id}/file")
def download_document(
    document_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    document = _owned(db, user, document_id)
    path = document_service.document_path(document)
    return FileResponse(
        path,
        media_type=document.mime_type,
        filename=document.original_filename,
        headers={"Cache-Control": "private, no-store"},
    )


@router.patch("/{document_id}", response_model=DocumentDetail)
def update_document(
    document_id: str,
    payload: DocumentUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetail:
    document = _owned(db, user, document_id)
    document.title = payload.title.strip()
    db.commit()
    db.refresh(document)
    return _detail(document)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    document_service.delete_document(db, user, document_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{document_id}/confirm-values", response_model=DocumentDetail)
def confirm_values(
    document_id: str,
    payload: ConfirmLabValuesRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetail:
    document = _owned(db, user, document_id)
    if not payload.confirmed:
        raise ValidationAppError("Values must be reviewed and confirmed before they are saved.")

    db.query(DocumentLabValue).filter(DocumentLabValue.document_id == document.id).delete()
    for item in payload.values:
        numeric = None
        try:
            numeric = float(item.raw_value)
        except ValueError:
            numeric = None
        flag = LabFlag.unknown
        if numeric is not None and item.reference_range:
            parts = [p.strip() for p in item.reference_range.replace("–", "-").split("-") if p.strip()]
            if len(parts) == 2:
                try:
                    low, high = float(parts[0]), float(parts[1])
                    flag = LabFlag.low if numeric < low else (LabFlag.high if numeric > high else LabFlag.normal)
                except ValueError:
                    flag = LabFlag.unknown
        db.add(
            DocumentLabValue(
                document_id=document.id,
                test_name=item.test_name,
                raw_value=item.raw_value,
                numeric_value=numeric,
                unit=item.unit,
                reference_range=item.reference_range,
                flag=flag,
                confirmed=True,
            )
        )
    health_record = HealthRecord(
        user_id=user.id,
        title=f"Lab results — {document.title}"[:160],
        category=HealthRecordCategory.lab_result,
        notes="Values confirmed by the account owner from an uploaded document.",
        document_id=document.id,
        tags=["lab", "confirmed"],
    )
    db.add(health_record)
    notify(
        db,
        user.id,
        kind="document",
        title="Lab values saved",
        body=f"Confirmed values from “{document.title}” were added to your health records.",
        link="/health-records",
    )
    db.commit()
    db.refresh(document)
    return _detail(document)
