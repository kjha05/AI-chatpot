"""Unit tests for the medical safety rules and the RAG pipeline."""
from __future__ import annotations

import asyncio

import numpy as np

from app.models.enums import SafetyLevel
from app.rag.chunking import chunk_text
from app.rag.embeddings import LOCAL_EMBEDDING_DIM, cosine_scores, local_embed
from app.rag.retriever import retrieve
from app.safety.guard import assess_user_message, emergency_guidance, review_assistant_output
from app.safety.rules import EMERGENCY_RULES


def test_emergency_rules_cover_multiple_languages():
    assert assess_user_message("I have crushing chest pain").level == SafetyLevel.emergency
    assert assess_user_message("मुझे सीने में दर्द है").level == SafetyLevel.emergency
    assert assess_user_message("माझी छातीत दुखत आहे").level == SafetyLevel.emergency
    assert assess_user_message("I feel short of breath and cannot breathe").level == SafetyLevel.emergency
    assert assess_user_message("I want to kill myself").level == SafetyLevel.emergency


def test_suicidal_ideation_is_flagged(client):
    assessment = assess_user_message("I keep thinking about suicide")
    assert assessment.level == SafetyLevel.emergency
    assert any("self-harm" in flag.lower() for flag in assessment.red_flags)


def test_urgent_rules_detected():
    assessment = assess_user_message("I have had a high fever for four days")
    assert assessment.level == SafetyLevel.urgent
    assert assessment.red_flags


def test_benign_message_is_not_escalated():
    assessment = assess_user_message("What foods are rich in iron?")
    assert assessment.level == SafetyLevel.info
    assert not assessment.medication_request
    assert not assessment.diagnosis_request


def test_medication_and_diagnosis_requests_are_detected():
    medication = assess_user_message("What medicine and dosage should I take for a cold?")
    assert medication.medication_request
    diagnosis = assess_user_message("Do I have diabetes?")
    assert diagnosis.diagnosis_request
    stopping = assess_user_message("Should I stop taking my blood pressure medication?")
    assert stopping.stop_medication_request


def test_every_emergency_rule_has_labels_in_all_languages():
    for rule in EMERGENCY_RULES:
        assert set(rule.label) == {"en", "hi", "mr"}
        assert all(rule.label.values())


def test_emergency_guidance_uses_regional_numbers():
    assessment = assess_user_message("I cannot breathe")
    india = emergency_guidance(assessment, {"primary": "112", "ambulance": "108"}, "en")
    assert "112" in india and "108" in india
    us = emergency_guidance(assessment, {"primary": "911"}, "en")
    assert "911" in us
    hindi = emergency_guidance(assessment, {"primary": "112"}, "hi")
    assert "112" in hindi and "आपातकालीन" in hindi


def test_output_review_removes_prescriptive_dosage():
    review = review_assistant_output("Take 500 mg paracetamol twice daily for your fever.")
    assert "500 mg" not in review.text
    assert "does not provide medicine names or dosages" in review.text
    assert review.level == SafetyLevel.caution
    assert "removed_prescriptive_dosage" in review.issues


def test_output_review_blocks_stopping_medication():
    review = review_assistant_output("You should stop taking your blood pressure medication.")
    assert "stop taking your blood pressure medication" not in review.text.lower()
    assert "removed_stop_medication_advice" in review.issues


def test_output_review_flags_false_reassurance_and_adds_disclaimer():
    review = review_assistant_output("You definitely do not have cancer, no need to see a doctor.")
    assert "flagged_diagnostic_claim" in review.issues
    assert "cannot confirm or rule out" in review.text
    assert "not a diagnosis" in review.text.lower()


def test_chunking_respects_size_and_produces_overlap():
    text = " ".join(["Hypertension is a common condition."] * 120)
    chunks = chunk_text(text, max_chars=400, overlap_chars=80)
    assert len(chunks) > 1
    assert all(len(chunk) <= 500 for chunk in chunks)


def test_chunk_overlap_starts_on_a_sentence_boundary():
    sentences = [
        f"Sentence number {index} explains a distinct health fact about the body."
        for index in range(60)
    ]
    chunks = chunk_text(" ".join(sentences), max_chars=300, overlap_chars=120)
    assert len(chunks) > 1
    # No chunk may start mid-word or mid-sentence because of the overlap.
    for chunk in chunks:
        assert chunk.startswith("Sentence number"), chunk[:60]
    # Consecutive chunks still share at least one whole sentence.
    for previous, following in zip(chunks, chunks[1:], strict=False):
        assert following.split(". ")[0] in previous, (previous[-60:], following[:60])


def test_local_embeddings_are_deterministic_and_normalised():
    first = local_embed(["high blood pressure"])[0]
    second = local_embed(["high blood pressure"])[0]
    assert first == second
    assert len(first) == LOCAL_EMBEDDING_DIM
    assert abs(float(np.linalg.norm(first)) - 1.0) < 1e-5


def test_cosine_similarity_ranks_related_text_higher():
    vectors = local_embed(["heart attack and chest pain", "skin rash and itching", "high blood pressure"])
    query = local_embed(["blood pressure"])[0]
    scores = cosine_scores(query, np.array(vectors, dtype=np.float32))
    assert int(np.argmax(scores)) == 2


def test_retrieval_returns_relevant_chunks(db):
    result = asyncio.run(retrieve(db, "How is high blood pressure prevented?", k=3))
    assert result.chunks, "expected retrieved knowledge chunks"
    assert result.embedding_model.startswith("local-hash")
    assert all(item.chunk.content for item in result.chunks)
    assert all(item.source.url.startswith("http") for item in result.chunks)


def test_retrieval_prefers_the_matching_topic(db):
    flu = asyncio.run(retrieve(db, "What are the common symptoms of flu?", k=3))
    assert flu.chunks
    assert any("influenza" in item.source.title.lower() for item in flu.chunks)

    anxiety = asyncio.run(retrieve(db, "I feel anxious all the time", k=3))
    assert anxiety.chunks
    assert any("anxiety" in item.source.title.lower() for item in anxiety.chunks)


def test_unrelated_questions_have_no_citable_sources(db):
    result = asyncio.run(retrieve(db, "How do I bake sourdough bread at home?", k=3))
    assert result.chunks == [], "off-topic questions must not cite medical sources"


def test_lexical_overlap_handles_common_word_variants():
    from app.rag.vector_store import lexical_overlap

    assert lexical_overlap("I feel anxious", "Anxiety is common", "Mental wellbeing") > 0
    assert lexical_overlap("any flu symptoms?", "Influenza vaccination", "") > 0
    assert lexical_overlap("sourdough bread", "Anxiety is common", "Mental wellbeing") == 0
