"""Text cleaning and chunking for the knowledge base."""
from __future__ import annotations

import re

WHITESPACE = re.compile(r"[ \t]+")
MULTI_NEWLINE = re.compile(r"\n{3,}")
SENTENCE_BREAK = re.compile(r"(?<=[.!?।])\s+")


def clean_text(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = WHITESPACE.sub(" ", text)
    text = MULTI_NEWLINE.sub("\n\n", text)
    return "\n".join(line.strip() for line in text.split("\n")).strip()


def _split_sentences(paragraph: str) -> list[str]:
    parts = SENTENCE_BREAK.split(paragraph)
    return [part.strip() for part in parts if part.strip()]


def _overlap_tail(text: str, overlap_chars: int) -> str:
    """Return the last whole sentences of text that fit in overlap_chars.

    A plain character slice can start in the middle of a word, which then
    appears as a broken fragment in retrieved context and extractive answers.
    Overlap therefore starts at a sentence boundary, or is left out.
    """
    if overlap_chars <= 0:
        return ""
    starts = [0, *(match.end() for match in SENTENCE_BREAK.finditer(text))]
    tail = ""
    for start in reversed(starts):
        candidate = text[start:].strip()
        if len(candidate) > overlap_chars:
            break
        tail = candidate
    return tail


def chunk_text(text: str, *, max_chars: int = 900, overlap_chars: int = 120) -> list[str]:
    """Split cleaned text into overlapping, sentence-aligned chunks."""
    cleaned = clean_text(text)
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]

    chunks: list[str] = []
    current: list[str] = []
    current_len = 0
    for paragraph in cleaned.split("\n\n"):
        for sentence in _split_sentences(paragraph):
            if len(sentence) > max_chars:
                # Hard-split very long sentences rather than dropping content.
                for start in range(0, len(sentence), max_chars):
                    piece = sentence[start : start + max_chars]
                    if current:
                        chunks.append(" ".join(current))
                        current, current_len = [], 0
                    chunks.append(piece)
                continue
            if current_len + len(sentence) + 1 > max_chars and current:
                previous = " ".join(current)
                chunks.append(previous)
                tail = _overlap_tail(previous, overlap_chars)
                current = [tail, sentence] if tail else [sentence]
                current_len = sum(len(item) + 1 for item in current)
            else:
                current.append(sentence)
                current_len += len(sentence) + 1
    if current:
        chunks.append(" ".join(current))
    return [chunk.strip() for chunk in chunks if chunk.strip()]
