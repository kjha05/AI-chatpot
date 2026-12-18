"""Health record schemas."""
from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Category = Literal[
    "report", "lab_result", "prescription", "imaging", "vaccination", "consultation", "note", "other"
]


class HealthRecordCreateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    category: Category = "note"
    notes: str | None = Field(default=None, max_length=4000)
    recorded_on: date | None = None
    document_id: str | None = None
    tags: list[str] = Field(default_factory=list, max_length=10)


class HealthRecordUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    category: Category | None = None
    notes: str | None = Field(default=None, max_length=4000)
    recorded_on: date | None = None
    tags: list[str] | None = Field(default=None, max_length=10)


class HealthRecordResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    category: str
    notes: str | None = None
    recorded_on: date | None = None
    document_id: str | None = None
    document_title: str | None = None
    tags: list[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
