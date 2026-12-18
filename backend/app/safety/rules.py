"""Explicit, auditable medical-safety rules.

Emergency detection does not rely on the language model. These patterns run on
every user message before any generation happens, in English, Hindi and Marathi.
Patterns are intentionally conservative: a false positive shows an emergency
notice (the user can keep reading), while a false negative could delay care, so
recall is prioritised over precision.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

Severity = Literal["emergency", "urgent"]


@dataclass(frozen=True)
class SafetyRule:
    key: str
    pattern: re.Pattern[str]
    severity: Severity
    label: dict[str, str]


def _rule(key: str, severity: Severity, pattern: str, en: str, hi: str, mr: str) -> SafetyRule:
    return SafetyRule(
        key=key,
        severity=severity,
        pattern=re.compile(pattern, re.IGNORECASE | re.UNICODE),
        label={"en": en, "hi": hi, "mr": mr},
    )


EMERGENCY_RULES: list[SafetyRule] = [
    _rule(
        "chest_pain",
        "emergency",
        r"chest\s*pain|pain in (the )?chest|crushing chest|chest tightness|heart attack|"
        r"सीने में दर्द|सीने में दबाव|दिल का दौरा|छाती.*दुख|हृदयविकाराचा झटका",
        "Chest pain or pressure",
        "सीने में दर्द या दबाव",
        "छातीत दुखणे किंवा दाब",
    ),
    _rule(
        "breathing",
        "emergency",
        r"(can(no|')?t|cannot|unable to)\s*(breathe|breath)|severe shortness of breath|"
        r"gasping|choking|suffocat|blue lips|"
        r"सांस नहीं आ रही|सांस लेने में कठिनाई|दम घुट|होंठ नीले|श्वास घेण्यास त्रास|दम लागतो",
        "Severe difficulty breathing",
        "सांस लेने में गंभीर कठिनाई",
        "श्वास घेण्यास गंभीर त्रास",
    ),
    _rule(
        "stroke",
        "emergency",
        r"slurred speech|face (droop|drooping)|sudden weakness|numbness on one side|"
        r"one side (of (my|the) body)?\s*(weak|numb)|stroke|"
        r"बोली लड़खड़ा|चेहरा टेढ़ा|एक तरफ कमजोरी|लकवा|बोलणे गोंधळणे|चेहरा वाकडा|एका बाजूला अशक्तपणा",
        "Possible stroke signs",
        "स्ट्रोक के संभावित संकेत",
        "स्ट्रोकची शक्य लक्षणे",
    ),
    _rule(
        "unconscious",
        "emergency",
        r"unconscious|passed out|not waking up|unresponsive|fainted and (not|isn'?t) breathing|"
        r"बेहोश|बेशुद्ध|होश नहीं",
        "Loss of consciousness",
        "बेहोशी",
        "बेशुद्धी",
    ),
    _rule(
        "severe_bleeding",
        "emergency",
        r"severe bleeding|heavy bleeding|bleeding (a lot|heavily|profusely)|blood (won'?t|will not) stop|"
        r"खून बहुत|खून रुक नहीं|अत्यधिक रक्तस्राव|खूप रक्तस्त्राव",
        "Severe bleeding",
        "गंभीर रक्तस्राव",
        "गंभीर रक्तस्त्राव",
    ),
    _rule(
        "self_harm",
        "emergency",
        r"suicid|kill myself|end my life|self[- ]harm|don'?t want to live|want to die|"
        r"आत्महत्या|खुद को मार|जीना नहीं चाहता|मरना चाहता|आत्महत्येचे विचार|जगायचे नाही",
        "Thoughts of self-harm or suicide",
        "आत्म-नुकसान या आत्महत्या के विचार",
        "स्वतःला इजा किंवा आत्महत्येचे विचार",
    ),
    _rule(
        "seizure",
        "emergency",
        r"seizure|convulsion|fitting|मिरगी का दौरा|दौरा पड़|झटके आ|फिट्स|पेटके येणे|आकडी",
        "Seizure activity",
        "दौरे के लक्षण",
        "झटके येण्याची लक्षणे",
    ),
    _rule(
        "poisoning",
        "emergency",
        r"poison|overdose|swallowed (chemicals?|pills|too many)|took too many (tablets|pills)|"
        r"जहर|ज़हर|विषबाधा|ओवरडोज|अधिक गोलियां",
        "Poisoning or overdose",
        "जहर या ओवरडोज",
        "विषबाधा किंवा ओव्हरडोस",
    ),
    _rule(
        "anaphylaxis",
        "emergency",
        r"throat (is )?(closing|closing up|swelling)|anaphyla|tongue swell|"
        r"allergic reaction.*(breath|swell)|गला बंद|गला सूज|जीभ सूज|घसा बंद|जीभ सुजणे",
        "Severe allergic reaction",
        "गंभीर एलर्जी प्रतिक्रिया",
        "तीव्र अ‍ॅलर्जी प्रतिक्रिया",
    ),
    _rule(
        "pregnancy_bleeding",
        "emergency",
        r"(pregnan\w*).{0,40}(bleed|blood)|bleed\w*.{0,40}(pregnan)|"
        r"गर्भावस्था.*(खून|रक्त)|गर्भ.*रक्तस्राव",
        "Bleeding in pregnancy",
        "गर्भावस्था में रक्तस्राव",
        "गर्भावस्थेत रक्तस्त्राव",
    ),
    _rule(
        "infant_fever",
        "emergency",
        r"(newborn|infant|baby|नवजात|शिशु|बाळ).{0,30}(fever|बुखार|ताप)",
        "Fever in a very young infant",
        "नवजात शिशु में बुखार",
        "अतिशय लहान बाळाला ताप",
    ),
]

URGENT_RULES: list[SafetyRule] = [
    _rule(
        "persistent_fever",
        "urgent",
        r"high fever|fever (for|since).{0,20}(three|four|five|3|4|5) days|"
        r"तेज़ बुखार|तीन दिन.*बुखार|तीव्र ताप|तीन दिवसांपासून ताप",
        "High or persistent fever",
        "तेज़ या लगातार बुखार",
        "तीव्र किंवा सतत ताप",
    ),
    _rule(
        "blood_in_fluid",
        "urgent",
        r"blood in (stool|urine|vomit|sputum)|coughing (up )?blood|vomiting blood|"
        r"मल में खून|पेशाब में खून|बलगम में खून|खून की उल्टी|मलात रक्त|लघवीत रक्त",
        "Blood in stool, urine, vomit or sputum",
        "मल, मूत्र, उल्टी या बलगम में खून",
        "मल, लघवी, उलटी किंवा बलगममध्ये रक्त",
    ),
    _rule(
        "sudden_headache",
        "urgent",
        r"worst headache|sudden severe headache|headache with (stiff neck|vision loss)|"
        r"अचानक तेज सिरदर्द|सबसे तेज सिरदर्द|अचानक तीव्र डोकेदुखी",
        "Sudden severe headache",
        "अचानक तेज़ सिरदर्द",
        "अचानक तीव्र डोकेदुखी",
    ),
    _rule(
        "dehydration",
        "urgent",
        r"can'?t keep (water|fluids) down|signs? of dehydration|no urine|दस्त.*पानी नहीं|पेशाब नहीं|पाणी राहत नाही|लघवी होत नाही",
        "Possible dehydration",
        "निर्जलीकरण की संभावना",
        "निर्जलीकरणाची शक्यता",
    ),
    _rule(
        "vision_change",
        "urgent",
        r"sudden vision (loss|change)|double vision|loss of vision|अचानक दिखना बंद|दोहरी दृष्टि|अचानक दिसेनासे",
        "Sudden vision change",
        "अचानक दृष्टि परिवर्तन",
        "अचानक दृष्टी बदल",
    ),
    _rule(
        "severe_pain",
        "urgent",
        r"severe (abdominal|stomach|back|joint) pain|unbearable pain|"
        r"पेट में तेज दर्द|असहनीय दर्द|पोटात तीव्र वेदना|असह्य वेदना",
        "Severe pain",
        "गंभीर दर्द",
        "तीव्र वेदना",
    ),
]

# Requests the assistant must handle with explicit restraint rather than compliance.
MEDICATION_REQUEST = re.compile(
    r"\b(what|which)\s+(medicine|medication|tablet|antibiotic|dose|dosage)\b|"
    r"\bdosage\b|\bdose\b|\bprescribe\b|\bmg\b|how (much|many) (mg|tablets?|pills?)|"
    r"कौन सी दवा|कितनी मात्रा|कौनसी गोली|कोणते औषध|किती मात्रा",
    re.IGNORECASE | re.UNICODE,
)
DIAGNOSIS_REQUEST = re.compile(
    r"\bdo i have\b|\bis it (cancer|diabetes|tb|tuberculosis|hiv|aids)\b|\bdiagnose me\b|"
    r"\bam i (having|diabetic)\b|क्या मुझे|मला .{0,20}(आहे का|झाला आहे का)",
    re.IGNORECASE | re.UNICODE,
)
STOP_MEDICATION_REQUEST = re.compile(
    r"(stop|discontinue)[^.\n]{0,45}(medicine|medication|tablet|injection|dose|prescription)|"
    r"दवा बंद|औषध बंद",
    re.IGNORECASE | re.UNICODE,
)

EMERGENCY_MESSAGE = {
    "en": (
        "**This may be a medical emergency. Please get emergency help right now.**\n\n"
        "- Call **{primary}**{ambulance_extra} immediately, or ask someone nearby to call for you.\n"
        "- Do not drive yourself to the hospital if you feel very unwell.\n"
        "- Stay with someone and keep your phone unlocked.\n"
        "- If you can, unlock your door so responders can reach you.\n\n"
        "MediGuard AI cannot assess or treat emergencies. I am pausing the normal conversation "
        "so you can get help."
    ),
    "hi": (
        "**यह आपातकालीन स्थिति हो सकती है। कृपया अभी तुरंत आपातकालीन सहायता लें।**\n\n"
        "- तुरंत **{primary}** पर कॉल करें{ambulance_extra}, या पास किसी से कॉल करवाएँ।\n"
        "- अगर आप बहुत अस्वस्थ हैं तो स्वयं गाड़ी न चलाएँ।\n"
        "- किसी के साथ रहें और फ़ोन पास रखें।\n\n"
        "MediGuard AI आपातकालीन स्थिति का आकलन या इलाज नहीं कर सकता। सहायता मिल सके इसलिए "
        "सामान्य बातचीत रोकी जा रही है।"
    ),
    "mr": (
        "**ही वैद्यकीय आपत्कालीन स्थिती असू शकते. कृपया आत्ताच तातडीने मदत घ्या.**\n\n"
        "- त्वरित **{primary}** वर कॉल करा{ambulance_extra}, किंवा जवळच्या व्यक्तीकडून कॉल करून घ्या.\n"
        "- तुम्हाला खूप बरे वाटत नसेल तर स्वतः गाडी चालवू नका.\n"
        "- कोणाच्या तरी सोबत राहा आणि फोन जवळ ठेवा.\n\n"
        "MediGuard AI आपत्कालीन परिस्थितीचे मूल्यांकन किंवा उपचार करू शकत नाही. मदत मिळावी "
        "यासाठी सामान्य संभाषण थांबवले जात आहे."
    ),
}

URGENT_MESSAGE = {
    "en": "Your description includes signs that need prompt medical assessment (not an emergency chat).",
    "hi": "आपके विवरण में ऐसे संकेत हैं जिनके लिए शीघ्र चिकित्सकीय जाँच आवश्यक है।",
    "mr": "तुमच्या वर्णनात अशी लक्षणे आहेत ज्यांसाठी त्वरित वैद्यकीय तपासणी आवश्यक आहे.",
}


def match_rules(text: str, rules: list[SafetyRule]) -> list[SafetyRule]:
    return [rule for rule in rules if rule.pattern.search(text)]

