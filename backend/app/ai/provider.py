"""AI provider factory and status reporting."""
from __future__ import annotations

from typing import Literal

from app.ai.base import AIProvider, AIUnavailableError
from app.ai.gemini import GeminiProvider
from app.ai.offline import OfflineProvider
from app.core.config import settings


def get_provider() -> AIProvider:
    mode = settings.resolved_ai_mode()
    if mode == "gemini":
        if not settings.GEMINI_API_KEY:
            raise AIUnavailableError("No AI provider is configured.")
        return GeminiProvider(settings.GEMINI_API_KEY)
    if settings.ENVIRONMENT == "production" and not settings.ALLOW_OFFLINE_AI_IN_PRODUCTION:
        raise AIUnavailableError(
            "No AI provider is configured. Set GEMINI_API_KEY to enable the assistant."
        )
    return OfflineProvider()


def ai_mode() -> Literal["live", "degraded", "unavailable"]:
    try:
        provider = get_provider()
    except AIUnavailableError:
        return "unavailable"
    return "live" if provider.mode == "live" else "degraded"


def ai_status() -> dict[str, object]:
    mode = ai_mode()
    return {
        "mode": mode,
        "configured": settings.ai_configured,
        "model": settings.GEMINI_MODEL if mode == "live" else "extractive-local",
        "provider": "gemini" if mode == "live" else ("offline-dev" if mode == "degraded" else None),
    }
