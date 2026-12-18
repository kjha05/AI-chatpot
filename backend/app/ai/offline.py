"""Offline development provider.

This provider does NOT call a language model. It produces a short extractive
summary of retrieved knowledge-base passages so that the product can be
developed and tested without an API key. Every response is explicitly labelled
as machine-generated offline output, and the API reports `ai_mode="degraded"`
so that the interface can show a persistent notice. It is never presented as
Gemini output and is refused in production unless explicitly allowed.
"""
from __future__ import annotations

import re

from app.ai.base import AIResult, ChatTurn
from app.rag.embeddings import LOCAL_EMBEDDING_DIM, LOCAL_EMBEDDING_MODEL, local_embed, local_embed_one

BANNER = "OFFLINE DEVELOPMENT MODE — no AI model is connected. This is an extractive summary of stored health information, not a generated answer."


def _sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    return [p.strip() for p in parts if len(p.strip()) > 30]


class OfflineProvider:
    name = "offline-dev"
    mode = "degraded"

    async def generate(
        self,
        *,
        system_prompt: str,
        history: list[ChatTurn],
        user_message: str,
        language: str = "en",
        grounded_context: str | None = None,
    ) -> AIResult:
        lines: list[str] = [BANNER, ""]
        if language == "hi":
            lines.append("**समझें: आपका प्रश्न**")
        elif language == "mr":
            lines.append("**समजून घ्या: तुमचा प्रश्न**")
        else:
            lines.append("**Understanding your concern**")
        lines.append(f"{user_message.strip()[:400]}")
        lines.append("")

        if grounded_context and grounded_context.strip():
            heading = {
                "hi": "**संदर्भित स्वास्थ्य जानकारी (संग्रहित स्रोतों से)**",
                "mr": "**संदर्भित आरोग्य माहिती (संग्रहित स्रोतांमधून)**",
            }.get(language, "**Relevant health information (from stored sources)**")
            lines.append(heading)
            for sentence in _sentences(grounded_context)[:6]:
                lines.append(f"- {sentence}")
            lines.append("")
        else:
            lines.append(
                "No relevant passage was found in the curated knowledge base for this question, "
                "and no language model is connected, so no answer can be generated."
            )
            lines.append("")

        lines.append(
            "**Next steps**\n- This offline summary cannot assess your personal situation. "
            "Please speak with a qualified healthcare professional about your symptoms."
        )
        lines.append(
            "\n**When to seek urgent help**\n- Seek emergency care for chest pain, severe breathing "
            "difficulty, sudden weakness or confusion, heavy bleeding, or thoughts of self-harm."
        )
        lines.append(
            "\n_This is general health information for education, not a diagnosis or prescription._"
        )
        return AIResult(
            text="\n".join(lines).strip(),
            provider=self.name,
            model="extractive-local",
            mode="degraded",
            notes=["offline_development_provider"],
        )

    async def embed(self, texts: list[str], *, purpose: str = "document") -> tuple[list[list[float]], str]:
        return local_embed(texts), LOCAL_EMBEDDING_MODEL


__all__ = ["OfflineProvider", "BANNER", "LOCAL_EMBEDDING_DIM", "local_embed_one"]
