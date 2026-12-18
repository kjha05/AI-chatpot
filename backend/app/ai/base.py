"""Provider-agnostic AI interfaces."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Protocol


class AIProviderError(Exception):
    """Raised when an AI provider fails or returns an unusable response."""


class AIUnavailableError(AIProviderError):
    """No AI provider is configured for this environment."""


@dataclass
class ChatTurn:
    role: str  # "user" | "assistant"
    content: str


@dataclass
class AIResult:
    text: str
    provider: str
    model: str
    mode: str  # "live" | "degraded"
    notes: list[str] = field(default_factory=list)


class AIProvider(Protocol):
    name: str
    mode: str

    async def generate(
        self,
        *,
        system_prompt: str,
        history: list[ChatTurn],
        user_message: str,
        language: str = "en",
        grounded_context: str | None = None,
    ) -> AIResult: ...

    async def embed(self, texts: list[str], *, purpose: str = "document") -> tuple[list[list[float]], str]:
        """Return embeddings and the model identifier that produced them."""
        ...
