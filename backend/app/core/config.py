"""Application configuration loaded from environment variables."""
from __future__ import annotations

import json
from functools import lru_cache
from typing import Any, Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # --- Application -------------------------------------------------------
    PROJECT_NAME: str = "MediGuard AI"
    API_V1_PREFIX: str = "/api/v1"
    ENVIRONMENT: Literal["development", "test", "production"] = "development"
    LOG_LEVEL: str = "INFO"
    DEBUG: bool = False

    # --- Security ----------------------------------------------------------
    SECRET_KEY: str = "dev-only-insecure-secret-change-me-in-production-0123456789"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 14
    PASSWORD_RESET_EXPIRE_MINUTES: int = 30
    BCRYPT_ROUNDS: int = 12
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: Literal["lax", "strict", "none"] = "lax"

    # --- CORS --------------------------------------------------------------
    CORS_ORIGINS: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:3000",
            "http://127.0.0.1:3000",
        ]
    )

    # --- Database ----------------------------------------------------------
    DATABASE_URL: str = "sqlite:///./mediguard.db"

    # --- AI provider -------------------------------------------------------
    GEMINI_API_KEY: str | None = None
    GEMINI_MODEL: str = "gemini-2.0-flash"
    GEMINI_EMBEDDING_MODEL: str = "text-embedding-004"
    GEMINI_TIMEOUT_SECONDS: float = 45.0
    # auto  -> Gemini when a key is configured, otherwise the offline dev provider
    # gemini-> force Gemini (errors surface to the client, never faked)
    # offline -> force the clearly-labelled local development provider
    AI_MODE: Literal["auto", "gemini", "offline"] = "auto"
    ALLOW_OFFLINE_AI_IN_PRODUCTION: bool = False
    RAG_TOP_K: int = 4
    CHAT_MAX_CONTEXT_MESSAGES: int = 12

    # --- Uploads -----------------------------------------------------------
    UPLOAD_DIR: str = "storage/documents"
    MAX_UPLOAD_MB: int = 15
    OCR_ENABLED: bool = True
    DOCUMENT_AI_CONSENT_REQUIRED: bool = True

    # --- Rate limiting -----------------------------------------------------
    RATE_LIMIT_ENABLED: bool = True
    AUTH_RATE_LIMIT_PER_MINUTE: int = 10
    API_RATE_LIMIT_PER_MINUTE: int = 120

    # --- Regional emergency resources --------------------------------------
    DEFAULT_REGION: str = "IN"
    EMERGENCY_NUMBERS: dict[str, dict[str, str]] = Field(
        default_factory=lambda: {
            "IN": {
                "primary": "112",
                "ambulance": "108",
                "label": "India — National Emergency Response (112), Ambulance (108)",
            },
            "US": {"primary": "911", "label": "United States — Emergency Services (911)"},
            "UK": {"primary": "999", "label": "United Kingdom — Emergency Services (999)"},
            "EU": {"primary": "112", "label": "European Union — Emergency Services (112)"},
            "DEFAULT": {"primary": "112", "label": "Local emergency services"},
        }
    )

    # --- Seed / bootstrap --------------------------------------------------
    SEED_DEMO_DATA: bool = True
    ADMIN_EMAIL: str | None = None
    ADMIN_PASSWORD: str | None = None

    @field_validator("CORS_ORIGINS", "EMERGENCY_NUMBERS", mode="before")
    @classmethod
    def _parse_structured(cls, value: Any) -> Any:
        """Allow list/dict values to be supplied as JSON strings in .env."""
        if isinstance(value, str):
            value = value.strip()
            if not value:
                return [] if "ORIGINS" in cls.__name__ else {}
            try:
                return json.loads(value)
            except json.JSONDecodeError as exc:  # pragma: no cover - config error
                raise ValueError(f"Invalid JSON configuration value: {value!r}") from exc
        return value

    @property
    def is_sqlite(self) -> bool:
        return self.DATABASE_URL.startswith("sqlite")

    @property
    def ai_configured(self) -> bool:
        return bool(self.GEMINI_API_KEY)

    def resolved_ai_mode(self) -> Literal["gemini", "offline"]:
        if self.AI_MODE == "gemini":
            return "gemini"
        if self.AI_MODE == "offline":
            return "offline"
        return "gemini" if self.ai_configured else "offline"

    def emergency_numbers(self, region: str | None) -> dict[str, str]:
        region = (region or self.DEFAULT_REGION).upper()
        return self.EMERGENCY_NUMBERS.get(region) or self.EMERGENCY_NUMBERS["DEFAULT"]

    def validate_runtime(self) -> list[str]:
        """Return human-readable configuration warnings."""
        warnings: list[str] = []
        if self.ENVIRONMENT == "production":
            if self.SECRET_KEY.startswith("dev-only"):
                warnings.append("SECRET_KEY is the insecure development default.")
            if self.resolved_ai_mode() == "offline" and not self.ALLOW_OFFLINE_AI_IN_PRODUCTION:
                warnings.append(
                    "No GEMINI_API_KEY configured: AI features will report an unavailable "
                    "provider instead of returning offline development answers."
                )
            if "*" in self.CORS_ORIGINS:
                warnings.append("CORS_ORIGINS must not contain '*' in production.")
        return warnings


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
