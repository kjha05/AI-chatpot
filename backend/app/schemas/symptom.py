"""Symptom information module schemas."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Urgency = Literal["emergency", "urgent", "routine"]


class SymptomSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    slug: str
    name: str
    category: str
    description: str
    is_red_flag: bool


class SymptomDetail(SymptomSummary):
    common_causes: list[str] = Field(default_factory=list)
    self_care: list[str] = Field(default_factory=list)
    urgent_signs: list[str] = Field(default_factory=list)


class SymptomCheckRequest(BaseModel):
    symptom_slugs: list[str] = Field(default_factory=list, max_length=12)
    free_text: str | None = Field(default=None, max_length=1500)
    duration: Literal["today", "few_days", "week", "weeks", "months", "unknown"] = "unknown"
    severity: Literal["mild", "moderate", "severe"] = "mild"
    has_fever: bool | None = None
    age_group: Literal["child", "adult", "older_adult", "unspecified"] = "unspecified"
    additional_context: str | None = Field(default=None, max_length=1000)
    language: Literal["en", "hi", "mr"] = "en"


class UrgencyGuidance(BaseModel):
    level: Urgency
    headline: str
    explanation: str
    next_steps: list[str] = Field(default_factory=list)
    emergency_numbers: dict[str, str] | None = None


class SymptomCheckResponse(BaseModel):
    urgency: UrgencyGuidance
    matched_symptoms: list[SymptomDetail] = Field(default_factory=list)
    red_flags: list[str] = Field(default_factory=list)
    general_information: list[str] = Field(default_factory=list)
    possible_categories: list[str] = Field(default_factory=list)
    self_care: list[str] = Field(default_factory=list)
    when_to_seek_care: list[str] = Field(default_factory=list)
    disclaimer: str
