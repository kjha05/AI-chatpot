"""Symptom information routes (educational guidance, not diagnosis)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.errors import NotFoundError
from app.db.session import get_db
from app.models.knowledge import Symptom
from app.models.user import User
from app.schemas.symptom import SymptomCheckRequest, SymptomCheckResponse, SymptomDetail, SymptomSummary
from app.services.symptom_service import check_symptoms, list_symptoms

router = APIRouter(prefix="/symptoms", tags=["Symptom Information"])


@router.get("", response_model=list[SymptomSummary])
def symptoms(
    q: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=60),
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SymptomSummary]:
    return [SymptomSummary.model_validate(item) for item in list_symptoms(db, query=q, category=category)]


@router.get("/categories", response_model=list[str])
def symptom_categories(_: User = Depends(get_current_user), db: Session = Depends(get_db)) -> list[str]:
    rows = db.execute(select(Symptom.category).distinct().order_by(Symptom.category)).scalars().all()
    return list(rows)


@router.get("/{slug}", response_model=SymptomDetail)
def symptom_detail(
    slug: str,
    _: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SymptomDetail:
    symptom = db.execute(select(Symptom).where(Symptom.slug == slug)).scalar_one_or_none()
    if symptom is None:
        raise NotFoundError("Symptom not found.")
    return SymptomDetail.model_validate(symptom)


@router.post("/check", response_model=SymptomCheckResponse)
def check(
    payload: SymptomCheckRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SymptomCheckResponse:
    region = user.profile.region if user.profile else None
    return check_symptoms(db, payload, region=region)
