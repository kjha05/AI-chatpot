"""Rule-based symptom information and urgency guidance.

This module deliberately does not predict diseases. It combines explicit
emergency red-flag rules, user-reported severity and curated symptom education
to advise on urgency and next steps.
"""
from __future__ import annotations

from sqlalchemy import Select, or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.knowledge import Symptom
from app.safety.guard import DISCLAIMER, assess_user_message
from app.schemas.symptom import SymptomCheckRequest, SymptomCheckResponse, SymptomDetail, UrgencyGuidance

CATEGORY_EXPLANATIONS = {
    "general": "general body response such as infection, fatigue or stress",
    "respiratory": "the respiratory system (nose, throat, airways, lungs)",
    "cardiovascular": "the heart and circulation",
    "neurological": "the brain and nervous system",
    "digestive": "the stomach, intestines and digestion",
    "musculoskeletal": "muscles, bones and joints",
    "skin": "the skin and its response to irritation or infection",
    "urinary": "the kidneys and urinary tract",
    "mental_health": "emotional wellbeing, sleep and stress",
    "endocrine": "hormones and metabolism",
}

URGENCY_COPY = {
    "emergency": {
        "en": (
            "Emergency warning signs are present",
            "Your description includes symptoms that can indicate a life-threatening problem. "
            "Do not wait for an online assessment.",
            [
                "Call the emergency number for your region now.",
                "Ask someone to stay with you and keep your phone nearby.",
                "Do not drive yourself if you feel very unwell.",
            ],
        ),
        "hi": (
            "आपातकालीन चेतावनी संकेत मौजूद हैं",
            "आपके विवरण में ऐसे लक्षण हैं जो जीवन-संकट की ओर संकेत कर सकते हैं। ऑनलाइन मूल्यांकन की प्रतीक्षा न करें।",
            [
                "अभी अपने क्षेत्र का आपातकालीन नंबर कॉल करें।",
                "किसी को अपने साथ रहने के लिए कहें और फ़ोन पास रखें।",
                "बहुत अस्वस्थ होने पर स्वयं गाड़ी न चलाएँ।",
            ],
        ),
        "mr": (
            "आपत्कालीन धोक्याची लक्षणे आढळली",
            "तुमच्या वर्णनात जीवघेणी परिस्थिती दर्शवू शकणारी लक्षणे आहेत. ऑनलाइन मूल्यांकनाची वाट पाहू नका.",
            [
                "आत्ताच तुमच्या प्रदेशाचा आपत्कालीन क्रमांक कॉल करा.",
                "कोणालातरी तुमच्यासोबत राहण्यास सांगा आणि फोन जवळ ठेवा.",
                "खूप बरे वाटत नसेल तर स्वतः गाडी चालवू नका.",
            ],
        ),
    },
    "urgent": {
        "en": (
            "Prompt medical assessment recommended",
            "These symptoms are not necessarily an emergency, but they should be assessed by a clinician "
            "within the next 24–48 hours.",
            [
                "Contact a doctor or your nearest clinic today.",
                "Keep a note of when symptoms started and what makes them worse.",
                "Go to an emergency department immediately if symptoms become severe.",
            ],
        ),
        "hi": (
            "शीघ्र चिकित्सकीय जाँच की सलाह",
            "ये लक्षण ज़रूरी नहीं कि आपातकाल हों, लेकिन अगले 24–48 घंटों में चिकित्सक से जाँच कराएँ।",
            [
                "आज ही डॉक्टर या निकटतम क्लिनिक से संपर्क करें।",
                "लक्षण कब शुरू हुए और कब बढ़ते हैं, इसका नोट रखें।",
                "लक्षण गंभीर हों तो तुरंत आपातकालीन विभाग जाएँ।",
            ],
        ),
        "mr": (
            "त्वरित वैद्यकीय तपासणीची शिफारस",
            "ही लक्षणे आपत्कालीन असतीलच असे नाही, पण पुढील 24–48 तासांत वैद्यांकडून तपासणी करून घ्या.",
            [
                "आजच डॉक्टर किंवा जवळच्या दवाखान्याशी संपर्क साधा.",
                "लक्षणे कधी सुरू झाली आणि कधी वाढतात याची नोंद ठेवा.",
                "लक्षणे गंभीर झाल्यास त्वरित आपत्कालीन विभागात जा.",
            ],
        ),
    },
    "routine": {
        "en": (
            "No emergency signs identified",
            "Nothing in your description matches our emergency rules. This is general information, "
            "not a diagnosis, and symptoms can still need medical review.",
            [
                "Monitor your symptoms and note any changes.",
                "Use sensible self-care such as rest and fluids where appropriate.",
                "See a doctor if symptoms persist beyond a few days or worsen.",
            ],
        ),
        "hi": (
            "आपातकालीन संकेत नहीं मिले",
            "आपके विवरण में आपातकालीन नियमों से मेल खाता कुछ नहीं है। यह सामान्य जानकारी है, निदान नहीं।",
            [
                "लक्षणों पर नज़र रखें और बदलाव नोट करें।",
                "उचित आराम और तरल पदार्थ लें।",
                "लक्षण कुछ दिनों से अधिक रहें या बढ़ें तो डॉक्टर को दिखाएँ।",
            ],
        ),
        "mr": (
            "आपत्कालीन लक्षणे आढळली नाहीत",
            "तुमच्या वर्णनात आपत्कालीन नियमांशी जुळणारे काही नाही. ही सामान्य माहिती आहे, निदान नाही.",
            [
                "लक्षणांवर लक्ष ठेवा आणि बदल नोंदवा.",
                "योग्य विश्रांती घ्या आणि पुरेसे पाणी प्या.",
                "लक्षणे काही दिवसांपेक्षा जास्त राहिल्यास किंवा वाढल्यास डॉक्टरांना भेटा.",
            ],
        ),
    },
}


def list_symptoms(db: Session, *, query: str | None = None, category: str | None = None) -> list[Symptom]:
    stmt: Select = select(Symptom).order_by(Symptom.name)
    if query:
        term = f"%{query.strip().lower()}%"
        stmt = stmt.where(or_(Symptom.name.ilike(term), Symptom.description.ilike(term)))
    if category:
        stmt = stmt.where(Symptom.category == category)
    return list(db.execute(stmt).scalars().all())


def _to_detail(symptom: Symptom) -> SymptomDetail:
    return SymptomDetail.model_validate(symptom)


def check_symptoms(db: Session, payload: SymptomCheckRequest, region: str | None = None) -> SymptomCheckResponse:
    symptoms = (
        list(db.execute(select(Symptom).where(Symptom.slug.in_(payload.symptom_slugs))).scalars().all())
        if payload.symptom_slugs
        else []
    )
    free_text = " ".join(
        part for part in [payload.free_text or "", payload.additional_context or ""] if part
    ).strip()
    assessment = assess_user_message(free_text) if free_text else None
    red_flags = list(assessment.red_flags) if assessment else []
    for symptom in symptoms:
        if symptom.is_red_flag and symptom.name not in red_flags:
            red_flags.append(symptom.name)

    level = "routine"
    if (assessment and assessment.level.value == "emergency") or any(s.is_red_flag for s in symptoms):
        level = "emergency"
    elif (
        (assessment and assessment.level.value == "urgent")
        or payload.severity == "severe"
        or (payload.has_fever and payload.age_group == "child")
        or (payload.severity == "moderate" and payload.duration in {"weeks", "months"})
    ):
        level = "urgent"

    language = payload.language if payload.language in URGENCY_COPY["routine"] else "en"
    headline, explanation, next_steps = URGENCY_COPY[level][language]
    numbers = settings.emergency_numbers(region)

    matched = [_to_detail(symptom) for symptom in symptoms]
    general_information = [symptom.description for symptom in symptoms]
    possible_categories = []
    for symptom in symptoms:
        explanation_text = CATEGORY_EXPLANATIONS.get(symptom.category, symptom.category.replace("_", " "))
        if explanation_text not in possible_categories:
            possible_categories.append(explanation_text)

    self_care: list[str] = []
    when_to_seek: list[str] = []
    for symptom in symptoms:
        for item in symptom.self_care or []:
            if item not in self_care:
                self_care.append(item)
        for item in symptom.urgent_signs or []:
            if item not in when_to_seek:
                when_to_seek.append(item)

    if not when_to_seek:
        when_to_seek = [
            "Symptoms that are severe, sudden or rapidly worsening.",
            "Symptoms that persist for more than a few days without improving.",
            "Any new symptom in a young child, an older adult or during pregnancy.",
        ]

    return SymptomCheckResponse(
        urgency=UrgencyGuidance(
            level=level,  # type: ignore[arg-type]
            headline=headline,
            explanation=explanation,
            next_steps=next_steps,
            emergency_numbers=numbers if level != "routine" else None,
        ),
        matched_symptoms=matched,
        red_flags=red_flags,
        general_information=general_information,
        possible_categories=possible_categories,
        self_care=self_care,
        when_to_seek_care=when_to_seek,
        disclaimer=DISCLAIMER[language],
    )
