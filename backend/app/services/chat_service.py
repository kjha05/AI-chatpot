"""Chat orchestration: safety triage, retrieval, generation and persistence."""
from __future__ import annotations

import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.base import AIProviderError, AIUnavailableError, ChatTurn
from app.ai.prompts import build_system_prompt
from app.ai.provider import ai_status, get_provider
from app.core.config import settings
from app.core.errors import NotFoundError
from app.db.base import utcnow
from app.models.conversation import Conversation, Message
from app.models.enums import Language, SafetyLevel
from app.models.user import User
from app.rag.retriever import build_context, retrieve, to_source_refs
from app.safety.guard import assess_user_message, emergency_guidance, review_assistant_output, urgent_guidance
from app.schemas.chat import ChatRequest, ChatResponse, MessageResponse, SafetyNotice

logger = logging.getLogger("mediguard.chat")

LANGUAGE_UNAVAILABLE = {
    "en": (
        "The AI assistant is not available right now. No answer was generated, and nothing has been "
        "simulated in its place. Please try again shortly, or use the Disease Library and Symptom "
        "Information sections, which work without the AI service."
    ),
    "hi": (
        "AI सहायक अभी उपलब्ध नहीं है। कोई उत्तर उत्पन्न नहीं किया गया। कृपया थोड़ी देर बाद पुनः प्रयास करें, "
        "या रोग जानकारी और लक्षण जानकारी अनुभाग का उपयोग करें।"
    ),
    "mr": (
        "AI सहाय्यक सध्या उपलब्ध नाही. कोणतेही उत्तर तयार केलेले नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा, "
        "किंवा रोग माहिती व लक्षण माहिती विभाग वापरा."
    ),
}

URGENT_TITLES = {
    "en": "Prompt medical assessment recommended",
    "hi": "शीघ्र चिकित्सकीय जाँच की सलाह",
    "mr": "त्वरित वैद्यकीय तपासणीची शिफारस",
}


def _conversation_for(db: Session, user: User, conversation_id: str | None, first_message: str, language: str) -> Conversation:
    if conversation_id:
        conversation = db.get(Conversation, conversation_id)
        if conversation is None or conversation.user_id != user.id:
            raise NotFoundError("Conversation not found.")
        return conversation
    title = " ".join(first_message.strip().split()[:8])[:80] or "New conversation"
    conversation = Conversation(user_id=user.id, title=title, language=Language(language))
    db.add(conversation)
    db.flush()
    return conversation


def _history_turns(db: Session, conversation: Conversation, limit: int) -> list[ChatTurn]:
    rows = db.execute(
        select(Message)
        .where(Message.conversation_id == conversation.id)
        .order_by(Message.created_at.desc())
        .limit(limit)
    ).scalars().all()
    turns = [
        ChatTurn(role="assistant" if message.role.value == "assistant" else "user", content=message.content)
        for message in reversed(rows)
        if message.role.value in {"user", "assistant"}
    ]
    return turns


def _message_response(message: Message) -> MessageResponse:
    return MessageResponse.model_validate(message)


async def handle_chat_message(db: Session, user: User, payload: ChatRequest) -> ChatResponse:
    profile = user.profile
    language = payload.language or (profile.language.value if profile else "en")
    numbers = settings.emergency_numbers(profile.region if profile else None)

    conversation = _conversation_for(db, user, payload.conversation_id, payload.message, language)
    history = _history_turns(db, conversation, settings.CHAT_MAX_CONTEXT_MESSAGES)
    assessment = assess_user_message(payload.message)

    user_message = Message(
        conversation_id=conversation.id,
        role="user",
        content=payload.message.strip(),
        sources=[],
        safety_level=assessment.level,
    )
    db.add(user_message)
    db.flush()

    status = ai_status()
    mode = status["mode"]
    notice: str | None = None
    sources: list = []
    provider_name: str | None = None
    model_name: str | None = None
    grounded = False
    output_level = SafetyLevel.info

    if assessment.level == SafetyLevel.emergency:
        assistant_text = emergency_guidance(assessment, numbers, language)
        output_level = SafetyLevel.emergency
        notice = "Emergency guidance was shown instead of an AI answer."
        safety = SafetyNotice(
            level="emergency",
            title="Emergency signs detected",
            message="MediGuard AI stopped the normal conversation so you can get emergency help.",
            red_flags=assessment.red_flags,
            emergency_numbers=numbers,
        )
    else:
        try:
            retrieval = await retrieve(db, payload.message)
            context, sources_block = build_context(retrieval.chunks)
            if retrieval.note:
                notice = retrieval.note
            system_prompt = build_system_prompt(
                language,
                grounded_context=context,
                sources_block=sources_block,
                medication_request=assessment.medication_request,
                diagnosis_request=assessment.diagnosis_request,
                stop_medication_request=assessment.stop_medication_request,
            )
            provider = get_provider()
            result = await provider.generate(
                system_prompt=system_prompt,
                history=history,
                user_message=payload.message,
                language=language,
                grounded_context=context,
            )
            review = review_assistant_output(result.text, language)
            assistant_text = review.text
            provider_name = result.provider
            model_name = result.model
            grounded = bool(retrieval.chunks)
            sources = [source.model_dump() for source in to_source_refs(retrieval.chunks)]
            output_level = review.level
            if result.mode == "degraded":
                mode = "degraded"
                notice = (
                    "Offline development mode: no language model is connected. This answer is an "
                    "extractive summary of stored health information, not AI-generated medical guidance."
                )
            if review.issues:
                logger.info("Safety review adjusted assistant output: %s", ",".join(review.issues))
        except AIUnavailableError:
            mode = "unavailable"
            assistant_text = LANGUAGE_UNAVAILABLE.get(language, LANGUAGE_UNAVAILABLE["en"])
            notice = "AI provider unavailable. No simulated answer was returned."
        except AIProviderError as exc:
            logger.warning("AI generation failed: %s", exc)
            mode = "unavailable"
            assistant_text = LANGUAGE_UNAVAILABLE.get(language, LANGUAGE_UNAVAILABLE["en"])
            notice = f"AI provider error: {exc}"

        if assessment.level == SafetyLevel.urgent:
            prefix = urgent_guidance(numbers, language)
            assistant_text = f"> {prefix}\n\n{assistant_text}"
            output_level = SafetyLevel.urgent
            safety = SafetyNotice(
                level="urgent",
                title=URGENT_TITLES.get(language, URGENT_TITLES["en"]),
                message=urgent_guidance(numbers, language),
                red_flags=assessment.red_flags,
                emergency_numbers=numbers,
            )
        else:
            safety = SafetyNotice(
                level="info",
                title="General health information",
                message=(
                    "MediGuard AI provides general educational information. It cannot diagnose conditions "
                    "or prescribe treatment."
                ),
                red_flags=[],
                emergency_numbers=numbers,
            )

    assistant_message = Message(
        conversation_id=conversation.id,
        role="assistant",
        content=assistant_text,
        sources=sources,
        safety_level=output_level,
        provider=provider_name,
        model=model_name,
        grounded=grounded,
    )
    db.add(assistant_message)
    conversation.updated_at = utcnow()
    if conversation.language.value != language:
        conversation.language = Language(language)
    db.commit()
    db.refresh(user_message)
    db.refresh(assistant_message)

    return ChatResponse(
        conversation_id=conversation.id,
        conversation_title=conversation.title,
        user_message=_message_response(user_message),
        assistant_message=_message_response(assistant_message),
        safety=safety,
        ai_mode="live" if mode == "live" else ("degraded" if mode == "degraded" else "unavailable"),
        notice=notice,
    )
