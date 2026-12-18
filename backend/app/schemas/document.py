"""Medical document analyzer schemas."""
from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class LabValueResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    test_name: str
    raw_value: str
    numeric_value: float | None = None
    unit: str | None = None
    reference_range: str | None = None
    flag: str = "unknown"
    confirmed: bool = False


class DocumentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    original_filename: str
    mime_type: str
    size_bytes: int
    status: str
    ocr_used: bool
    page_count: int | None = None
    ai_processing_consented: bool
    processing_error: str | None = None
    created_at: datetime
    updated_at: datetime
    lab_value_count: int = 0


class DocumentDetail(DocumentResponse):
    extracted_text: str | None = None
    lab_values: list[LabValueResponse] = Field(default_factory=list)


class DocumentUpdateRequest(BaseModel):
    title: str = Field(min_length=1, max_length=160)


class LabValueInput(BaseModel):
    test_name: str = Field(min_length=1, max_length=120)
    raw_value: str = Field(min_length=1, max_length=60)
    unit: str | None = Field(default=None, max_length=40)
    reference_range: str | None = Field(default=None, max_length=80)


class ConfirmLabValuesRequest(BaseModel):
    """Structured health data is only stored after the user reviews the values."""

    values: list[LabValueInput] = Field(min_length=1, max_length=100)
    confirmed: bool = Field(default=True)


class DocumentExplanationRequest(BaseModel):
    term: str = Field(min_length=2, max_length=200)


class DocumentExplanationResponse(BaseModel):
    term: str
    explanation: str
    mode: Literal["live", "degraded", "unavailable"]
    notice: str | None = None


class DocumentAnalyzeResponse(BaseModel):
    document: DocumentDetail
    notice: str | None = None
