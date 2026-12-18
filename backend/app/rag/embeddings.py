"""Embedding helpers with a deterministic local fallback.

When a Gemini key is configured, embeddings come from Google's embedding model.
Without a key the application uses a hashed lexical embedding (word unigrams and
bigrams with sub-linear term weighting, L2-normalised into 384 dimensions).
That keeps retrieval genuinely functional offline while clearly reporting the
embedding model used, so a mixed index is never silently assumed compatible.
"""
from __future__ import annotations

import hashlib
import math
import re
from collections import Counter

import numpy as np

LOCAL_EMBEDDING_MODEL = "local-hash-v1"
LOCAL_EMBEDDING_DIM = 384

_WORD_RE = re.compile(r"[a-z0-9]+")

STOPWORDS = {
    "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has", "have", "in", "is",
    "it", "its", "of", "on", "or", "that", "the", "their", "this", "to", "was", "were", "will",
    "with", "you", "your", "can", "may", "not", "but", "if", "when", "what", "how", "which",
}


def _tokens(text: str) -> list[str]:
    words = [w for w in _WORD_RE.findall(text.lower()) if w not in STOPWORDS and len(w) > 2]
    bigrams = [f"{words[i]}_{words[i + 1]}" for i in range(len(words) - 1)]
    return words + bigrams


def _bucket(token: str) -> tuple[int, float]:
    digest = hashlib.blake2b(token.encode("utf-8"), digest_size=8).digest()
    value = int.from_bytes(digest, "big")
    return value % LOCAL_EMBEDDING_DIM, 1.0 if (value >> 63) & 1 else -1.0


def local_embed_one(text: str) -> list[float]:
    vector = np.zeros(LOCAL_EMBEDDING_DIM, dtype=np.float32)
    counts = Counter(_tokens(text))
    for token, count in counts.items():
        index, sign = _bucket(token)
        vector[index] += sign * (1.0 + math.log(count))
    norm = float(np.linalg.norm(vector))
    if norm == 0:
        return vector.tolist()
    return (vector / norm).tolist()


def local_embed(texts: list[str]) -> list[list[float]]:
    return [local_embed_one(text) for text in texts]


def cosine_scores(query: list[float], matrix: np.ndarray) -> np.ndarray:
    if matrix.size == 0:
        return np.array([])
    q = np.asarray(query, dtype=np.float32)
    q_norm = float(np.linalg.norm(q))
    if q_norm == 0:
        return np.zeros(matrix.shape[0])
    return (matrix @ q) / (np.linalg.norm(matrix, axis=1) * q_norm + 1e-9)
