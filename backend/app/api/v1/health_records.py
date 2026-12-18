"""Private personal health record routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, pagination
from app.core.errors import NotFoundError, ValidationAppError
from app.db.base import utcnow
from app.db.session import get_db
from app.models.document import HealthRecord, UploadedDocument
from app.models.enums import HealthRecordCategory
from app.models.user import User
from app.schemas.common import Page
from app.schemas.health_record import HealthRecordCreateRequest, HealthRecordResponse, HealthRecordUpdateRequest

router = APIRouter(prefix="/health-records", tags=["Health Records"])


def _serialise(db: Session, record: HealthRecord) -> HealthRecordResponse:
    document_title = None
    if record.document_id:
        document = db.get(UploadedDocument, record.document_id)
        document_title = document.title if document else None
    return HealthRecordResponse(
        id=record.id,
        title=record.title,
        category=record.category.value,
        notes=record.notes,
        recorded_on=record.recorded_on,
        document_id=record.document_id,
        document_title=document_title,
        tags=record.tags or [],
        created_at=record.created_at,
        updated_at=record.updated_at,
    )


def _owned(db: Session, user: User, record_id: str) -> HealthRecord:
    record = db.get(HealthRecord, record_id)
    if record is None or record.user_id != user.id:
        raise NotFoundError("Health record not found.")
    return record


@router.get("", response_model=Page[HealthRecordResponse])
def list_records(
    category: str | None = Query(default=None, max_length=24),
    q: str | None = Query(default=None, max_length=120),
    page_params: dict = Depends(pagination),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Page[HealthRecordResponse]:
    query = select(HealthRecord).where(HealthRecord.user_id == user.id)
    count_query = select(func.count(HealthRecord.id)).where(HealthRecord.user_id == user.id)
    if category:
        try:
            parsed = HealthRecordCategory(category)
        except ValueError as exc:
            raise ValidationAppError("Unknown record category.") from exc
        query = query.where(HealthRecord.category == parsed)
        count_query = count_query.where(HealthRecord.category == parsed)
    if q:
        pattern = f"%{q.strip()}%"
        query = query.where(HealthRecord.title.ilike(pattern))
        count_query = count_query.where(HealthRecord.title.ilike(pattern))

    total = int(db.execute(count_query).scalar_one())
    records = db.execute(
        query.order_by(HealthRecord.created_at.desc())
        .offset(page_params["offset"])
        .limit(page_params["page_size"])
    ).scalars().all()
    return Page.build(
        [_serialise(db, record) for record in records],
        total,
        page_params["page"],
        page_params["page_size"],
    )


@router.post("", response_model=HealthRecordResponse, status_code=status.HTTP_201_CREATED)
def create_record(
    payload: HealthRecordCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> HealthRecordResponse:
    if payload.document_id:
        document = db.get(UploadedDocument, payload.document_id)
        if document is None or document.user_id != user.id:
            raise ValidationAppError("The linked document could not be found.")
    record = HealthRecord(
        user_id=user.id,
        title=payload.title.strip(),
        category=HealthRecordCategory(payload.category),
        notes=payload.notes,
        recorded_on=payload.recorded_on,
        document_id=payload.document_id,
        tags=payload.tags,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return _serialise(db, record)


@router.patch("/{record_id}", response_model=HealthRecordResponse)
def update_record(
    record_id: str,
    payload: HealthRecordUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> HealthRecordResponse:
    record = _owned(db, user, record_id)
    data = payload.model_dump(exclude_unset=True)
    if "title" in data and data["title"]:
        record.title = data["title"].strip()
    if "category" in data and data["category"]:
        record.category = HealthRecordCategory(data["category"])
    if "notes" in data:
        record.notes = data["notes"]
    if "recorded_on" in data:
        record.recorded_on = data["recorded_on"]
    if "tags" in data and data["tags"] is not None:
        record.tags = data["tags"]
    record.updated_at = utcnow()
    db.commit()
    db.refresh(record)
    return _serialise(db, record)


@router.delete("/{record_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_record(
    record_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    record = _owned(db, user, record_id)
    db.delete(record)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
