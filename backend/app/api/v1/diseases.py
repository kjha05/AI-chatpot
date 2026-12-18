"""Public disease information library routes."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import pagination
from app.db.session import get_db
from app.models.enums import ContentStatus
from app.models.knowledge import Disease
from app.schemas.common import Page
from app.schemas.disease import CategoryCount, DiseaseDetail, DiseaseListItem

router = APIRouter(prefix="/diseases", tags=["Disease Library"])


@router.get("", response_model=Page[DiseaseListItem])
def list_diseases(
    q: str | None = Query(default=None, max_length=120),
    category: str | None = Query(default=None, max_length=60),
    page_params: dict = Depends(pagination),
    db: Session = Depends(get_db),
) -> Page[DiseaseListItem]:
    base = select(Disease).where(Disease.status == ContentStatus.published)
    count_query = select(func.count(Disease.id)).where(Disease.status == ContentStatus.published)
    if q:
        pattern = f"%{q.strip().lower()}%"
        condition = or_(Disease.search_text.ilike(pattern), Disease.name.ilike(pattern))
        base = base.where(condition)
        count_query = count_query.where(condition)
    if category:
        base = base.where(Disease.category == category)
        count_query = count_query.where(Disease.category == category)

    total = int(db.execute(count_query).scalar_one())
    rows = db.execute(
        base.order_by(Disease.name).offset(page_params["offset"]).limit(page_params["page_size"])
    ).scalars().all()
    items = [DiseaseListItem.model_validate(row) for row in rows]
    return Page.build(items, total, page_params["page"], page_params["page_size"])


@router.get("/categories", response_model=list[CategoryCount])
def categories(db: Session = Depends(get_db)) -> list[CategoryCount]:
    rows = db.execute(
        select(Disease.category, func.count(Disease.id))
        .where(Disease.status == ContentStatus.published)
        .group_by(Disease.category)
        .order_by(Disease.category)
    ).all()
    return [CategoryCount(category=row[0], count=int(row[1])) for row in rows]


@router.get("/{slug}", response_model=DiseaseDetail)
def get_disease(slug: str, db: Session = Depends(get_db)) -> DiseaseDetail:
    disease = db.execute(
        select(Disease).where(Disease.slug == slug, Disease.status == ContentStatus.published)
    ).scalar_one_or_none()
    if disease is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Disease not found.")
    return DiseaseDetail.model_validate(disease)
