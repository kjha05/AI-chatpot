"""Disease library schemas."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, HttpUrl


class ReferenceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    publisher: str
    url: str


class DiseaseListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    slug: str
    name: str
    category: str
    summary: str
    status: str = "published"
    last_reviewed_at: datetime | None = None


class DiseaseDetail(DiseaseListItem):
    overview: str
    symptoms: list[str] = Field(default_factory=list)
    risk_factors: list[str] = Field(default_factory=list)
    prevention: list[str] = Field(default_factory=list)
    treatment_info: str = ""
    when_to_seek_care: list[str] = Field(default_factory=list)
    reviewed_by: str | None = None
    references: list[ReferenceResponse] = Field(default_factory=list)


class ReferenceInput(BaseModel):
    title: str = Field(min_length=3, max_length=240)
    publisher: str = Field(min_length=2, max_length=160)
    url: HttpUrl


class DiseaseCreateRequest(BaseModel):
    slug: str = Field(min_length=3, max_length=120, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    name: str = Field(min_length=3, max_length=160)
    category: str = Field(min_length=3, max_length=60)
    summary: str = Field(min_length=10, max_length=400)
    overview: str = Field(min_length=30)
    symptoms: list[str] = Field(min_length=1)
    risk_factors: list[str] = Field(default_factory=list)
    prevention: list[str] = Field(default_factory=list)
    treatment_info: str = ""
    when_to_seek_care: list[str] = Field(default_factory=list)
    references: list[ReferenceInput] = Field(default_factory=list)
    status: Literal["draft", "in_review", "published", "archived"] = "draft"


class DiseaseUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=3, max_length=160)
    category: str | None = Field(default=None, min_length=3, max_length=60)
    summary: str | None = Field(default=None, min_length=10, max_length=400)
    overview: str | None = Field(default=None, min_length=30)
    symptoms: list[str] | None = None
    risk_factors: list[str] | None = None
    prevention: list[str] | None = None
    treatment_info: str | None = None
    when_to_seek_care: list[str] | None = None
    references: list[ReferenceInput] | None = None
    status: Literal["draft", "in_review", "published", "archived"] | None = None


class CategoryCount(BaseModel):
    category: str
    count: int
