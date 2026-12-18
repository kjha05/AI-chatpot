"""Medical safety layer: input triage and output review."""
from __future__ import annotations

import re
from dataclasses import dataclass, field

from app.models.enums import SafetyLevel
from app.safety.rules import (
    DIAGNOSIS_REQUEST,
    EMERGENCY_MESSAGE,
    EMERGENCY_RULES,
    MEDICATION_REQUEST,
    STOP_MEDICATION_REQUEST,
    URGENT_MESSAGE,
    URGENT_RULES,
    match_rules,
)

DISCLAIMER = {
    "en": (
        "This is general health information for education only — not a diagnosis, prescription or "
        "substitute for professional medical advice. Please consult a qualified healthcare professional."
    ),
    "hi": (
        "यह केवल शैक्षिक सामान्य स्वास्थ्य जानकारी है — यह निदान, पर्चा या पेशेवर चिकित्सकीय सलाह का "
        "विकल्प नहीं है। कृपया योग्य चिकित्सक से परामर्श लें।"
    ),
    "mr": (
        "हे केवळ शैक्षणिक सामान्य आरोग्य माहिती आहे — हे निदान, औषधोपचार किंवा व्यावसायिक वैद्यकीय "
        "सल्ल्याचा पर्याय नाही. कृपया पात्र वैद्यांशी सल्लामसलत करा."
    ),
}


@dataclass
class SafetyAssessment:
    level: SafetyLevel = SafetyLevel.info
    red_flags: list[str] = field(default_factory=list)
    medication_request: bool = False
    diagnosis_request: bool = False
    stop_medication_request: bool = False


@dataclass
class OutputReview:
    text: str
    level: SafetyLevel
    issues: list[str] = field(default_factory=list)


def assess_user_message(text: str) -> SafetyAssessment:
    emergency = match_rules(text, EMERGENCY_RULES)
    urgent = match_rules(text, URGENT_RULES)
    level = SafetyLevel.info
    if emergency:
        level = SafetyLevel.emergency
    elif urgent:
        level = SafetyLevel.urgent
    return SafetyAssessment(
        level=level,
        red_flags=[rule.label["en"] for rule in emergency + urgent],
        medication_request=bool(MEDICATION_REQUEST.search(text)),
        diagnosis_request=bool(DIAGNOSIS_REQUEST.search(text)),
        stop_medication_request=bool(STOP_MEDICATION_REQUEST.search(text)),
    )


def emergency_guidance(assessment: SafetyAssessment, numbers: dict[str, str], language: str) -> str:
    lang = language if language in EMERGENCY_MESSAGE else "en"
    primary = numbers.get("primary", "112")
    ambulance = numbers.get("ambulance")
    extra = ""
    if ambulance:
        extra = {"en": f" (ambulance {ambulance})", "hi": f" (एम्बुलेंस {ambulance})", "mr": f" (रुग्णवाहिका {ambulance})"}[lang]
    body = EMERGENCY_MESSAGE[lang].format(primary=primary, ambulance_extra=extra)
    if assessment.red_flags:
        joined = ", ".join(assessment.red_flags)
        body += {"en": f"\n\nDetected warning signs: {joined}.",
                 "hi": f"\n\nपहचाने गए चेतावनी संकेत: {joined}.",
                 "mr": f"\n\nओळखलेली धोक्याची लक्षणे: {joined}."}[lang]
    return body


def urgent_guidance(numbers: dict[str, str], language: str) -> str:
    lang = language if language in URGENT_MESSAGE else "en"
    primary = numbers.get("primary", "112")
    tail = {
        "en": f" If symptoms worsen quickly, call {primary} or go to the nearest emergency department.",
        "hi": f" यदि लक्षण तेजी से बिगड़ें, तो {primary} पर कॉल करें या निकटतम आपातकालीन विभाग जाएँ।",
        "mr": f" लक्षणे वेगाने बिघडल्यास {primary} वर कॉल करा किंवा जवळच्या आपत्कालीन विभागात जा.",
    }[lang]
    return URGENT_MESSAGE[lang] + tail


# --- Output guardrails -----------------------------------------------------

_DOSAGE_SENTENCE = re.compile(
    r"[^.\n]*\b(?:take|use|give|start|apply)\b[^.\n]*\b\d+(?:\.\d+)?\s?(?:mg|mcg|ml|g|iu|tablets?|pills?|drops?)\b[^.\n]*[.\n]?",
    re.IGNORECASE,
)
_STOP_MEDS_SENTENCE = re.compile(
    r"[^.\n]*\b(?:stop|discontinue)\b[^.\n]*\b(?:medicine|medication|tablet|injection|dose|prescription)\b[^.\n]*[.\n]?",
    re.IGNORECASE,
)
_FALSE_REASSURANCE = re.compile(
    r"you (?:definitely|certainly|surely) (?:do not|don't) have|it is (?:definitely|clearly) not|"
    r"no need to (?:see|consult) a doctor|you don't need (?:a |any )?(?:doctor|medical (?:help|attention))",
    re.IGNORECASE,
)
_DIAGNOSIS_CLAIM = re.compile(
    r"\byou (?:definitely |clearly |certainly )?have (?:cancer|diabetes|tuberculosis|tb|hiv|aids|asthma|"
    r"pneumonia|hepatitis|malaria|dengue|typhoid|covid)\b",
    re.IGNORECASE,
)


def review_assistant_output(text: str, language: str = "en") -> OutputReview:
    """Post-process generated text and report safety interventions applied."""
    issues: list[str] = []
    cleaned = text

    if _DOSAGE_SENTENCE.search(cleaned):
        cleaned = _DOSAGE_SENTENCE.sub(
            "MediGuard AI does not provide medicine names or dosages. A qualified clinician or "
            "pharmacist can advise on any medication.\n", cleaned
        )
        issues.append("removed_prescriptive_dosage")

    if _STOP_MEDS_SENTENCE.search(cleaned):
        cleaned = _STOP_MEDS_SENTENCE.sub(
            "Please do not stop or change prescribed medication without speaking to the clinician "
            "who prescribed it.\n", cleaned
        )
        issues.append("removed_stop_medication_advice")

    if _FALSE_REASSURANCE.search(cleaned) or _DIAGNOSIS_CLAIM.search(cleaned):
        cleaned += (
            "\n\n> Safety note: this information cannot confirm or rule out any condition. "
            "Only a qualified healthcare professional, after an examination and tests, can do that."
        )
        issues.append("flagged_diagnostic_claim")

    disclaimer = DISCLAIMER.get(language, DISCLAIMER["en"])
    lowered = cleaned.lower()
    if "not a diagnosis" not in lowered and "not a substitute" not in lowered:
        cleaned = f"{cleaned.rstrip()}\n\n_{disclaimer}_"

    level = SafetyLevel.caution if issues else SafetyLevel.info
    return OutputReview(text=cleaned.strip(), level=level, issues=issues)
