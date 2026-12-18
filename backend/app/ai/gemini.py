"""Google Gemini provider (server-side only)."""
from __future__ import annotations

import logging

import httpx

from app.ai.base import AIProviderError, AIResult, ChatTurn
from app.core.config import settings

logger = logging.getLogger("mediguard.ai.gemini")

API_ROOT = "https://generativelanguage.googleapis.com/v1beta"
MAX_HISTORY_TURNS = 20


class GeminiProvider:
    name = "gemini"
    mode = "live"

    def __init__(self, api_key: str, model: str | None = None) -> None:
        self._api_key = api_key
        self.model = model or settings.GEMINI_MODEL

    async def generate(
        self,
        *,
        system_prompt: str,
        history: list[ChatTurn],
        user_message: str,
        language: str = "en",
        grounded_context: str | None = None,
    ) -> AIResult:
        contents = [
            {"role": "model" if turn.role == "assistant" else "user", "parts": [{"text": turn.content}]}
            for turn in history[-MAX_HISTORY_TURNS:]
        ]
        contents.append({"role": "user", "parts": [{"text": user_message}]})

        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": {
                "temperature": 0.25,
                "topP": 0.9,
                "maxOutputTokens": 1400,
            },
        }
        url = f"{API_ROOT}/models/{self.model}:generateContent"
        try:
            async with httpx.AsyncClient(timeout=settings.GEMINI_TIMEOUT_SECONDS) as client:
                response = await client.post(
                    url, params={"key": self._api_key}, json=payload
                )
        except httpx.HTTPError as exc:
            logger.warning("Gemini request failed: %s", type(exc).__name__)
            raise AIProviderError("Could not reach the AI provider.") from exc

        if response.status_code in (400, 403):
            logger.error("Gemini rejected the request (status %s)", response.status_code)
            raise AIProviderError("The AI provider rejected the request.")
        if response.status_code == 429:
            raise AIProviderError("The AI provider is rate limiting requests. Please retry shortly.")
        if response.status_code >= 500:
            raise AIProviderError("The AI provider is temporarily unavailable.")
        if response.status_code != 200:
            raise AIProviderError(f"Unexpected AI provider status ({response.status_code}).")

        try:
            data = response.json()
        except ValueError as exc:
            raise AIProviderError("The AI provider returned an unreadable response.") from exc

        candidate = (data.get("candidates") or [{}])[0]
        if candidate.get("finishReason") in {"SAFETY", "PROHIBITED_CONTENT", "BLOCKED"}:
            raise AIProviderError("The AI provider declined to answer this request.")
        parts = candidate.get("content", {}).get("parts") or []
        text = "".join(part.get("text", "") for part in parts).strip()
        if not text:
            feedback = data.get("promptFeedback", {}).get("blockReason")
            raise AIProviderError(
                "The AI provider returned an empty response." + (f" ({feedback})" if feedback else "")
            )
        return AIResult(text=text, provider=self.name, model=self.model, mode="live")

    async def embed(self, texts: list[str], *, purpose: str = "document") -> tuple[list[list[float]], str]:
        if not texts:
            return [], settings.GEMINI_EMBEDDING_MODEL
        model = settings.GEMINI_EMBEDDING_MODEL
        task_type = "RETRIEVAL_DOCUMENT" if purpose == "document" else "RETRIEVAL_QUERY"
        payload = {
            "requests": [
                {
                    "model": f"models/{model}",
                    "content": {"parts": [{"text": text[:8000]}]},
                    "taskType": task_type,
                }
                for text in texts
            ]
        }
        url = f"{API_ROOT}/models/{model}:batchEmbedContents"
        try:
            async with httpx.AsyncClient(timeout=settings.GEMINI_TIMEOUT_SECONDS) as client:
                response = await client.post(url, params={"key": self._api_key}, json=payload)
            response.raise_for_status()
            data = response.json()
            vectors = [item["values"] for item in data.get("embeddings", [])]
        except (httpx.HTTPError, KeyError, ValueError) as exc:
            raise AIProviderError("Could not generate embeddings from the AI provider.") from exc
        if len(vectors) != len(texts):
            raise AIProviderError("Embedding provider returned an unexpected number of vectors.")
        return vectors, model
