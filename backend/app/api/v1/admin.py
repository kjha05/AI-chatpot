"""Administrator routes: content, knowledge base, users, analytics and monitoring."""
from __future__ import annotations

import logging
from datetime import timedelta

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.ai.provider import ai_status
from app.api.deps import client_meta, pagination, require_admin
from app.core.config import settings
from app.core.errors import ConflictError, NotFoundError, ValidationAppError
from app.db.base import utcnow
from app.db.session import get_db
from app.models.conversation import Conversation, Message
from app.models.document import UploadedDocument
from app.models.enums import ContentStatus, DocumentStatus, FeedbackStatus, SafetyLevel, UserRole
from app.models.knowledge import Disease, KnowledgeChunk, KnowledgeSource, MedicalReference
from app.models.system import ErrorLog, Feedback
from app.models.user import AuditLog, User
from app.schemas.common import Page
from app.schemas.disease import DiseaseCreateRequest, DiseaseDetail, DiseaseUpdateRequest, DiseaseListItem
from app.schemas.system import (
    AdminHealthResponse,
    AdminStatsResponse,
    AdminUserResponse,
    AdminUserUpdateRequest,
    ErrorLogResponse,
    FeedbackResolveRequest,
    FeedbackResponse,
    IngestResponse,
    KnowledgeSourceCreateRequest,
    KnowledgeSourceResponse,
)
from app.models.enums import HealthRecordCategory  # noqa: F401  (kept for schema parity)
from app.rag.ingest import ingest_disease, ingest_text
from app.services.audit import record_audit
from app.services.document_service import ocr_available, ocr_status_message, storage_root
from app.services.notifications import notify

logger = logging.getLogger("mediguard.admin")
router = APIRouter(prefix="/admin", tags=["Administration"], dependencies=[Depends(require_admin)])


def _search_text(payload: DiseaseCreateRequest | DiseaseUpdateRequest, existing: Disease | None = None) -> str:
    parts = [
        payload.name or (existing.name if existing else ""),
        payload.category or (existing.category if existing else ""),
        payload.summary or (existing.summary if existing else ""),
        payload.overview or (existing.overview if existing else ""),
        " ".join(payload.symptoms or (existing.symptoms if existing else [])),
        " ".join(payload.risk_factors or []),
        " ".join(payload.prevention or []),
    ]
    return " ".join(part for part in parts if part).lower()[:8000]


def _replace_references(db: Session, disease: Disease, references: list) -> None:
    for existing in list(disease.references):
        db.delete(existing)
    db.flush()
    for ref in references:
        db.add(
            MedicalReference(
                disease_id=disease.id,
                title=ref.title,
                publisher=ref.publisher,
                url=str(ref.url),
                accessed_at=utcnow(),
            )
        )


@router.get("/stats", response_model=AdminStatsResponse)
def stats(db: Session = Depends(get_db)) -> AdminStatsResponse:
    now = utcnow()
    week_ago = now - timedelta(days=7)
    messages_7d = int(
        db.execute(select(func.count(Message.id)).where(Message.created_at >= week_ago)).scalar_one()
    )
    usage: dict[str, int] = {}
    rows = db.execute(select(Message.created_at).where(Message.created_at >= week_ago)).scalars().all()
    for created_at in rows:
        day = created_at.date().isoformat()
        usage[day] = usage.get(day, 0) + 1
    usage_by_day = [
        {"date": (now - timedelta(days=offset)).date().isoformat(),
         "messages": usage.get((now - timedelta(days=offset)).date().isoformat(), 0)}
        for offset in range(6, -1, -1)
    ]
    info = ai_status()
    return AdminStatsResponse(
        users_total=int(db.execute(select(func.count(User.id))).scalar_one()),
        users_active_7d=int(
            db.execute(select(func.count(User.id)).where(User.last_login_at >= week_ago)).scalar_one()
        ),
        admins=int(
            db.execute(select(func.count(User.id)).where(User.role == UserRole.admin)).scalar_one()
        ),
        conversations_total=int(db.execute(select(func.count(Conversation.id))).scalar_one()),
        messages_total=int(db.execute(select(func.count(Message.id))).scalar_one()),
        messages_7d=messages_7d,
        documents_total=int(db.execute(select(func.count(UploadedDocument.id))).scalar_one()),
        documents_failed=int(
            db.execute(
                select(func.count(UploadedDocument.id)).where(UploadedDocument.status == DocumentStatus.failed)
            ).scalar_one()
        ),
        diseases_published=int(
            db.execute(
                select(func.count(Disease.id)).where(Disease.status == ContentStatus.published)
            ).scalar_one()
        ),
        diseases_in_review=int(
            db.execute(
                select(func.count(Disease.id)).where(Disease.status == ContentStatus.in_review)
            ).scalar_one()
        ),
        knowledge_sources=int(db.execute(select(func.count(KnowledgeSource.id))).scalar_one()),
        knowledge_chunks=int(db.execute(select(func.count(KnowledgeChunk.id))).scalar_one()),
        feedback_open=int(
            db.execute(
                select(func.count(Feedback.id)).where(Feedback.status == FeedbackStatus.open.value)
            ).scalar_one()
        ),
        safety_events_7d=int(
            db.execute(
                select(func.count(Message.id)).where(
                    Message.created_at >= week_ago,
                    Message.safety_level.in_([SafetyLevel.urgent, SafetyLevel.emergency]),
                )
            ).scalar_one()
        ),
        ai_mode=str(info["mode"]),
        ai_model=str(info["model"] or ""),
        ai_configured=bool(info["configured"]),
        usage_by_day=usage_by_day,
    )


@router.get("/health", response_model=AdminHealthResponse)
def system_health(db: Session = Depends(get_db)) -> AdminHealthResponse:
    database = "ok"
    try:
        db.execute(select(1))
    except Exception:  # pragma: no cover
        database = "error"
    uploads_writable = True
    try:
        probe = storage_root() / ".admin-write-test"
        probe.write_text("ok", encoding="utf-8")
        probe.unlink(missing_ok=True)
    except OSError:  # pragma: no cover
        uploads_writable = False
    info = ai_status()
    return AdminHealthResponse(
        status="ok" if database == "ok" else "degraded",
        database=database,
        ai_provider=str(info["provider"] or "none"),
        ai_mode=str(info["mode"]),
        ocr_available=ocr_available(),
        uploads_writable=uploads_writable,
        environment=settings.ENVIRONMENT,
        version="1.0.0",
        warnings=settings.validate_runtime() + ([ocr_status_message()] if ocr_status_message() else []),
        error_logs_recent=int(
            db.execute(
                select(func.count(ErrorLog.id)).where(ErrorLog.created_at >= utcnow() - timedelta(days=1))
            ).scalar_one()
        ),
    )


@router.get("/users", response_model=Page[AdminUserResponse])
def list_users(
    q: str | None = Query(default=None, max_length=120),
    page_params: dict = Depends(pagination),
    db: Session = Depends(get_db),
) -> Page[AdminUserResponse]:
    query = select(User)
    count_query = select(func.count(User.id))
    if q:
        pattern = f"%{q.strip()}%"
        condition = or_(User.email.ilike(pattern), User.full_name.ilike(pattern))
        query = query.where(condition)
        count_query = count_query.where(condition)
    total = int(db.execute(count_query).scalar_one())
    users = db.execute(
        query.order_by(User.created_at.desc()).offset(page_params["offset"]).limit(page_params["page_size"])
    ).scalars().all()
    items = []
    for user in users:
        items.append(
            AdminUserResponse(
                id=user.id,
                email=user.email,
                full_name=user.full_name,
                role=user.role.value,
                is_active=user.is_active,
                created_at=user.created_at,
                last_login_at=user.last_login_at,
                conversation_count=int(
                    db.execute(
                        select(func.count(Conversation.id)).where(Conversation.user_id == user.id)
                    ).scalar_one()
                ),
                document_count=int(
                    db.execute(
                        select(func.count(UploadedDocument.id)).where(UploadedDocument.user_id == user.id)
                    ).scalar_one()
                ),
            )
        )
    return Page.build(items, total, page_params["page"], page_params["page_size"])


@router.patch("/users/{user_id}", response_model=AdminUserResponse)
def update_user(
    user_id: str,
    payload: AdminUserUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> AdminUserResponse:
    user = db.get(User, user_id)
    if user is None:
        raise NotFoundError("User not found.")
    if user.id == admin.id and (payload.is_active is False or payload.role == "user"):
        raise ConflictError("You cannot remove your own administrator access.")
    if payload.role is not None:
        user.role = UserRole(payload.role)
    if payload.is_active is not None:
        user.is_active = payload.is_active
        if not payload.is_active:
            from app.models.user import RefreshToken

            for session in db.execute(
                select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
            ).scalars():
                session.revoked_at = utcnow()
    record_audit(
        db,
        action="admin.user_updated",
        actor_id=admin.id,
        actor_email=admin.email,
        target_type="user",
        target_id=user.id,
        meta={"role": payload.role, "is_active": payload.is_active},
    )
    db.commit()
    db.refresh(user)
    return AdminUserResponse(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role.value,
        is_active=user.is_active,
        created_at=user.created_at,
        last_login_at=user.last_login_at,
    )


@router.get("/diseases", response_model=Page[DiseaseListItem])
def list_all_diseases(
    q: str | None = Query(default=None, max_length=120),
    content_status: str | None = Query(default=None, alias="status"),
    page_params: dict = Depends(pagination),
    db: Session = Depends(get_db),
) -> Page[DiseaseListItem]:
    query = select(Disease)
    count_query = select(func.count(Disease.id))
    if q:
        pattern = f"%{q.strip().lower()}%"
        query = query.where(Disease.search_text.ilike(pattern))
        count_query = count_query.where(Disease.search_text.ilike(pattern))
    if content_status:
        try:
            parsed = ContentStatus(content_status)
        except ValueError as exc:
            raise ValidationAppError("Unknown content status.") from exc
        query = query.where(Disease.status == parsed)
        count_query = count_query.where(Disease.status == parsed)
    total = int(db.execute(count_query).scalar_one())
    rows = db.execute(
        query.order_by(Disease.updated_at.desc()).offset(page_params["offset"]).limit(page_params["page_size"])
    ).scalars().all()
    return Page.build(
        [DiseaseListItem.model_validate(row) for row in rows],
        total,
        page_params["page"],
        page_params["page_size"],
    )


@router.post("/diseases", response_model=DiseaseDetail, status_code=status.HTTP_201_CREATED)
def create_disease(
    payload: DiseaseCreateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> DiseaseDetail:
    if db.execute(select(Disease).where(Disease.slug == payload.slug)).scalar_one_or_none():
        raise ConflictError("A disease with this slug already exists.")
    disease = Disease(
        slug=payload.slug,
        name=payload.name,
        category=payload.category,
        summary=payload.summary,
        overview=payload.overview,
        symptoms=payload.symptoms,
        risk_factors=payload.risk_factors,
        prevention=payload.prevention,
        treatment_info=payload.treatment_info,
        when_to_seek_care=payload.when_to_seek_care,
        status=ContentStatus(payload.status),
        search_text=_search_text(payload),
        last_reviewed_at=utcnow() if payload.status == "published" else None,
        reviewed_by=admin.email if payload.status == "published" else None,
    )
    db.add(disease)
    db.flush()
    _replace_references(db, disease, payload.references)
    record_audit(
        db,
        action="admin.disease_created",
        actor_id=admin.id,
        actor_email=admin.email,
        target_type="disease",
        target_id=disease.id,
    )
    db.commit()
    db.refresh(disease)
    return DiseaseDetail.model_validate(disease)


@router.patch("/diseases/{disease_id}", response_model=DiseaseDetail)
async def update_disease(
    disease_id: str,
    payload: DiseaseUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> DiseaseDetail:
    disease = db.get(Disease, disease_id)
    if disease is None:
        raise NotFoundError("Disease not found.")
    data = payload.model_dump(exclude_unset=True, exclude={"references"})
    for field, value in data.items():
        if field == "status" and value:
            disease.status = ContentStatus(value)
            if value == "published":
                disease.last_reviewed_at = utcnow()
                disease.reviewed_by = admin.email
        elif field == "summary":
            disease.summary = value
        elif value is not None:
            setattr(disease, field, value)
    if payload.references is not None:
        _replace_references(db, disease, payload.references)
    disease.search_text = _search_text(payload, disease)
    record_audit(
        db,
        action="admin.disease_updated",
        actor_id=admin.id,
        actor_email=admin.email,
        target_type="disease",
        target_id=disease.id,
        meta={"status": disease.status.value},
    )
    db.commit()
    db.refresh(disease)

    if disease.status == ContentStatus.published:
        try:
            await ingest_disease(db, disease)
        except Exception:  # pragma: no cover - provider failure must not lose edits
            logger.exception("Could not re-index disease %s", disease.id)
    db.refresh(disease)
    return DiseaseDetail.model_validate(disease)


@router.post("/diseases/{disease_id}/reindex", response_model=IngestResponse)
async def reindex_disease(
    disease_id: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> IngestResponse:
    disease = db.get(Disease, disease_id)
    if disease is None:
        raise NotFoundError("Disease not found.")
    if disease.status != ContentStatus.published:
        raise ValidationAppError("Only published entries can be indexed for retrieval.")
    source = await ingest_disease(db, disease)
    chunks = int(
        db.execute(
            select(func.count(KnowledgeChunk.id)).where(KnowledgeChunk.source_id == source.id)
        ).scalar_one()
    )
    record_audit(
        db,
        action="admin.disease_reindexed",
        actor_id=admin.id,
        target_type="disease",
        target_id=disease.id,
    )
    db.commit()
    return IngestResponse(source_id=source.id, chunks_created=chunks, embedding_model="see chunks")


@router.get("/knowledge", response_model=list[KnowledgeSourceResponse])
def list_knowledge(db: Session = Depends(get_db)) -> list[KnowledgeSourceResponse]:
    sources = db.execute(select(KnowledgeSource).order_by(KnowledgeSource.created_at.desc())).scalars().all()
    result = []
    for source in sources:
        count = int(
            db.execute(
                select(func.count(KnowledgeChunk.id)).where(KnowledgeChunk.source_id == source.id)
            ).scalar_one()
        )
        result.append(
            KnowledgeSourceResponse(
                id=source.id,
                title=source.title,
                publisher=source.publisher,
                url=source.url,
                status=source.status.value,
                license_note=source.license_note,
                created_at=source.created_at,
                chunk_count=count,
            )
        )
    return result


@router.post("/knowledge", response_model=IngestResponse, status_code=status.HTTP_201_CREATED)
async def create_knowledge(
    payload: KnowledgeSourceCreateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> IngestResponse:
    source = KnowledgeSource(
        title=payload.title,
        publisher=payload.publisher,
        url=payload.url,
        license_note=payload.license_note,
        status=ContentStatus.published,
        created_by=admin.id,
    )
    db.add(source)
    db.flush()
    chunks = await ingest_text(db, source, payload.content)
    record_audit(
        db,
        action="admin.knowledge_created",
        actor_id=admin.id,
        actor_email=admin.email,
        target_type="knowledge_source",
        target_id=source.id,
        meta={"chunks": chunks},
    )
    db.commit()
    return IngestResponse(source_id=source.id, chunks_created=chunks, embedding_model="configured provider")


@router.delete("/knowledge/{source_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_knowledge(
    source_id: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> Response:
    source = db.get(KnowledgeSource, source_id)
    if source is None:
        raise NotFoundError("Knowledge source not found.")
    record_audit(
        db,
        action="admin.knowledge_deleted",
        actor_id=admin.id,
        target_type="knowledge_source",
        target_id=source_id,
    )
    db.delete(source)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/knowledge/reindex", response_model=IngestResponse)
async def reindex_all(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> IngestResponse:
    diseases = db.execute(
        select(Disease).where(Disease.status == ContentStatus.published)
    ).scalars().all()
    total = 0
    for disease in diseases:
        try:
            source = await ingest_disease(db, disease)
            total += int(
                db.execute(
                    select(func.count(KnowledgeChunk.id)).where(KnowledgeChunk.source_id == source.id)
                ).scalar_one()
            )
        except Exception:  # pragma: no cover
            logger.exception("Re-index failed for %s", disease.slug)
    record_audit(db, action="admin.knowledge_reindexed", actor_id=admin.id, meta={"diseases": len(diseases)})
    db.commit()
    return IngestResponse(source_id="all", chunks_created=total, embedding_model="configured provider")


@router.get("/feedback", response_model=Page[FeedbackResponse])
def list_feedback(
    status_filter: str | None = Query(default=None, alias="status"),
    page_params: dict = Depends(pagination),
    db: Session = Depends(get_db),
) -> Page[FeedbackResponse]:
    query = select(Feedback, User.email).outerjoin(User, Feedback.user_id == User.id)
    count_query = select(func.count(Feedback.id))
    if status_filter:
        query = query.where(Feedback.status == status_filter)
        count_query = count_query.where(Feedback.status == status_filter)
    total = int(db.execute(count_query).scalar_one())
    rows = db.execute(
        query.order_by(Feedback.created_at.desc()).offset(page_params["offset"]).limit(page_params["page_size"])
    ).all()
    items = [
        FeedbackResponse(
            id=feedback.id,
            category=feedback.category,
            message=feedback.message,
            rating=feedback.rating,
            status=feedback.status,
            admin_note=feedback.admin_note,
            created_at=feedback.created_at,
            resolved_at=feedback.resolved_at,
            user_email=email,
        )
        for feedback, email in rows
    ]
    return Page.build(items, total, page_params["page"], page_params["page_size"])


@router.patch("/feedback/{feedback_id}", response_model=FeedbackResponse)
def resolve_feedback(
    feedback_id: str,
    payload: FeedbackResolveRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> FeedbackResponse:
    feedback = db.get(Feedback, feedback_id)
    if feedback is None:
        raise NotFoundError("Feedback not found.")
    feedback.status = FeedbackStatus.resolved.value if payload.resolved else FeedbackStatus.open.value
    feedback.admin_note = payload.admin_note
    feedback.resolved_at = utcnow() if payload.resolved else None
    if feedback.user_id:
        notify(
            db,
            feedback.user_id,
            kind="feedback",
            title="Your feedback was reviewed",
            body=payload.admin_note or "Thank you — your feedback has been reviewed by our team.",
            link="/settings",
        )
    record_audit(db, action="admin.feedback_reviewed", actor_id=admin.id, target_type="feedback", target_id=feedback.id)
    db.commit()
    db.refresh(feedback)
    return FeedbackResponse(
        id=feedback.id,
        category=feedback.category,
        message=feedback.message,
        rating=feedback.rating,
        status=feedback.status,
        admin_note=feedback.admin_note,
        created_at=feedback.created_at,
        resolved_at=feedback.resolved_at,
    )


@router.get("/error-logs", response_model=Page[ErrorLogResponse])
def error_logs(page_params: dict = Depends(pagination), db: Session = Depends(get_db)) -> Page[ErrorLogResponse]:
    total = int(db.execute(select(func.count(ErrorLog.id))).scalar_one())
    rows = db.execute(
        select(ErrorLog).order_by(ErrorLog.created_at.desc())
        .offset(page_params["offset"]).limit(page_params["page_size"])
    ).scalars().all()
    return Page.build(
        [ErrorLogResponse.model_validate(row) for row in rows],
        total,
        page_params["page"],
        page_params["page_size"],
    )


@router.get("/audit-logs")
def audit_logs(
    page_params: dict = Depends(pagination),
    db: Session = Depends(get_db),
) -> dict:
    total = int(db.execute(select(func.count(AuditLog.id))).scalar_one())
    rows = db.execute(
        select(AuditLog).order_by(AuditLog.created_at.desc())
        .offset(page_params["offset"]).limit(page_params["page_size"])
    ).scalars().all()
    return {
        "total": total,
        "page": page_params["page"],
        "page_size": page_params["page_size"],
        "items": [
            {
                "id": row.id,
                "action": row.action,
                "actor_email": row.actor_email,
                "target_type": row.target_type,
                "target_id": row.target_id,
                "meta": row.meta,
                "ip_address": row.ip_address,
                "created_at": row.created_at.isoformat(),
            }
            for row in rows
        ],
    }
