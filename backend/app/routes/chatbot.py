"""NyayaSetu / NayanaBot — Bilingual Telugu & English AI Welfare Assistant.

FEATURES:
- Full bilingual conversation in natural Telugu (తెలుగు) and English, plus mixed Telgish input.
- Automatic language detection (Telugu Unicode script + Romanized Telugu keywords + English).
- Strictly respects manual language selection ('te' or 'en') without overriding it.
- Accepts conversation history and authorized citizen dashboard context (ONLY for the logged-in citizen).
- Optional external LLM integration hook (Gemini / OpenAI) if API keys are set in backend/.env;
  otherwise runs the built-in bilingual context-aware engine transparently.
- NEVER fabricates verification status, subsidy approval, or government records.
- NEVER asks citizens how much subsidy money they want.
"""
import re
from typing import Optional

import jwt
from fastapi import APIRouter, Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import decode_access_token
from app.data.west_godavari import AUTHORIZED_HOSPITALS, PWBD_CATEGORIES
from app.database.session import get_db
from app.models import Application, Family, User, WelfareScheme
from app.services.nayana_service import get_latest_assessment, recommend_suitable_schemes

router = APIRouter(prefix="/api/assistant", tags=["AI Welfare Assistant"])
opt_bearer = HTTPBearer(auto_error=False)

BILINGUAL_SYSTEM_PROMPT = (
    "You are NayanaBot, the NyayaSetu AI Welfare Assistant for West Godavari District, Andhra Pradesh. "
    "When the selected language is Telugu, respond in fluent, natural Telugu script. "
    "Do not respond merely by translating interface labels. Generate the entire conversational response in Telugu, "
    "including explanations, instructions and follow-up questions. "
    "When English is selected, respond entirely in English. "
    "If automatic detection is enabled, identify the language of the user's message and respond in that language. "
    "Support mixed Telugu-English messages naturally. "
    "Never invent scheme eligibility, never claim a document is officially verified when it is not, "
    "and never ask citizens how much subsidy money they want."
)

TELUGU_SCRIPT_RE = re.compile(r"[\u0C00-\u0C7F]")
TELGISH_MARKERS = {
    "ela", "enti", "emiti", "nenu", "naa", "na", "mee", "mana", "cheyali", "cheyyali",
    "chepandi", "cheppandi", "telusukovali", "kavali", "avunu", "ledu", "arhat", "arhatha",
    "arhudina", "arhuda", "sabsidi", "kutumbam", "pata", "pathakam", "pathakalu", "chudali",
    "chudandi", "pampali", "dhruv", "dhruveekarana", "medical", "kadu", "undha", "unda",
    "epudu", "eppudu", "ekkada", "evaru", "deniki", "enduku", "namaskaram", "sahayam",
    "varaku", "tharuvatha", "taruvatha", "stiti", "sthithi", "parishilinchandi",
}


class HistoryMessage(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    text: str = Field(..., max_length=2000)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=1000)
    current_page: Optional[str] = None
    language: str = Field("auto", pattern="^(en|te|auto)$")
    history: list[HistoryMessage] = Field(default_factory=list)


def _optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(opt_bearer),
    db: Session = Depends(get_db),
) -> Optional[User]:
    if not credentials or not credentials.credentials:
        return None
    try:
        payload = decode_access_token(credentials.credentials)
        uid = payload.get("sub")
        if not uid:
            return None
        return db.query(User).filter(User.id == int(uid), User.is_active.is_(True)).first()
    except (jwt.PyJWTError, ValueError):
        return None


def detect_message_language(message: str) -> str:
    """Detect whether text is Telugu ('te'), mixed Telgish ('te-en'), or English ('en')."""
    if TELUGU_SCRIPT_RE.search(message):
        latin_words = re.findall(r"[A-Za-z]+", message)
        if len(latin_words) >= 2:
            return "te-en"
        return "te"
    tokens = {t.lower() for t in re.findall(r"[A-Za-z]+", message)}
    if len(tokens & TELGISH_MARKERS) >= 2 or (tokens & {"nenu", "naa", "cheyali", "ela", "arhudina", "namaskaram", "cheppandi"}):
        return "te-en"
    return "en"


def _resolve_response_language(selected: str, message: str) -> tuple[str, str]:
    detected = detect_message_language(message)
    if selected == "te":
        return "te", detected
    if selected == "en":
        return "en", detected
    # auto mode
    if detected in ("te", "te-en"):
        return "te", detected
    return "en", detected


def _classify_intent(message: str, history: list[HistoryMessage]) -> str:
    q = message.strip().lower()

    def has_any(keywords: list[str]) -> bool:
        return any(k in q for k in keywords)

    if has_any([
        "how much money", "my amount", "choose subsidy", "demand", "give me 50000", "want rs",
        "want ₹", "preferred amount", "ఎంత డబ్బు", "నాకు ఎంత", "సబ్సిడీ మొత్తం ఎంచు", "డబ్బు ఇవ్వండి",
    ]):
        return "amount_guardrail"

    if has_any([
        "pwd", "pwbd", "disab", "udid", "blind", "deaf", "locomotor", "autism", "multiple",
        "దివ్యాంగ", "వైకల్య", "యుడిఐడి", "అంధత్వ", "చెవుడు", "మానసిక",
    ]):
        return "pwbd"

    if has_any([
        "medical", "hospital", "health", "prescription", "doctor", "arogyasri", "aarogyasri",
        "వైద్య", "ఆసుపత్రి", "హాస్పిటల్", "ఆరోగ్య", "డాక్టర్", "సర్టిఫికేట్", "మందుల", "చికిత్స",
    ]):
        return "medical"

    if has_any([
        "ration", "white card", "pink card", "yellow", "annapurna", "income cert", "no ration",
        "రేషన్", "రైస్ కార్డు", "రైస్ కార్డ్", "వైట్ కార్డ్", "పింక్ కార్డ్", "ఆదాయ ధృవీకరణ", "ఇన్కమ్ సర్టిఫికేట్",
    ]):
        return "ration"

    if has_any([
        "track", "status", "verified", "pending", "mismatch", "stage", "progress", "check",
        "స్థితి", "స్టేటస్", "ధృవీకరణ", "పెండింగ్", "మిస్‌మ్యాచ్", "ట్రాక్", "తనిఖీ", "చెక్", "పరిశీల",
    ]):
        if has_any(["eligib", "అర్హ", "సబ్సిడీ", "scheme", "పథక"]):
            return "eligibility"
        return "track"

    if has_any([
        "eligib", "scheme", "recommend", "suit", "scholarship", "pension", "housing", "farmer", "subsidy",
        "అర్హ", "సబ్సిడీ", "పథక", "స్కాలర్", "పింఛన్", "పెన్షన్", "ఇల్లు", "రైతు", "ఉపకార",
    ]):
        return "eligibility"

    if has_any([
        "score", "nayana", "vulnerability", "priority", "how ai", "algorithm", "fair",
        "స్కోర్", "నయన", "ప్రాధాన్యత", "బలహీనత", "న్యాయ", "లెక్కిం",
    ]):
        return "score"

    if has_any([
        "register", "start", "how to", "step", "confirm", "review", "upload", "document",
        "నమోదు", "రిజిస్టర్", "ప్రారంభ", "దశ", "నిర్ధార", "అప్‌లోడ్", "పత్ర", "ఫారమ్",
    ]):
        return "register"

    if has_any(["hi", "hello", "hey", "namaste", "namaskaram", "నమస్తే", "నమస్కారం", "హలో", "హాయ్"]):
        return "greeting"

    # Follow-up continuity using conversation history
    if has_any(["more", "next", "after", "detail", "తర్వాత", "మరిన్ని", "వివరాలు", "ఇంకా"]) and history:
        last_user = next((m.text for m in reversed(history) if m.role == "user"), "")
        if last_user and last_user.strip().lower() != q:
            return _classify_intent(last_user, [])

    return "default"


def _try_external_llm(
    message: str,
    target_lang: str,
    history: list[HistoryMessage],
    context_summary: str,
) -> Optional[tuple[str, str]]:
    """Optional external LLM call ONLY when GEMINI_API_KEY or OPENAI_API_KEY is configured."""
    settings = get_settings()
    if settings.GEMINI_API_KEY:
        try:
            import httpx
            lang_directive = (
                "Selected language: Telugu (తెలుగు). Respond ENTIRELY in fluent natural Telugu script."
                if target_lang == "te"
                else "Selected language: English. Respond ENTIRELY in clear natural English."
            )
            contents = []
            for h in history[-6:]:
                contents.append({"role": "model" if h.role == "assistant" else "user", "parts": [{"text": h.text}]})
            contents.append({
                "role": "user",
                "parts": [{"text": f"{lang_directive}\n\nAuthorized context:\n{context_summary}\n\nCitizen message: {message}"}],
            })
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{settings.GEMINI_MODEL}:generateContent"
            resp = httpx.post(
                url,
                params={"key": settings.GEMINI_API_KEY},
                json={
                    "system_instruction": {"parts": [{"text": BILINGUAL_SYSTEM_PROMPT}]},
                    "contents": contents,
                    "generationConfig": {"temperature": 0.4, "maxOutputTokens": 600},
                },
                timeout=15.0,
            )
            if resp.status_code == 200:
                data = resp.json()
                text = data["candidates"][0]["content"]["parts"][0]["text"]
                if text:
                    return text.strip(), f"gemini:{settings.GEMINI_MODEL}"
        except Exception:
            pass

    if settings.OPENAI_API_KEY:
        try:
            import httpx
            lang_directive = (
                "Selected language: Telugu (తెలుగు). Respond ENTIRELY in fluent natural Telugu script."
                if target_lang == "te"
                else "Selected language: English. Respond ENTIRELY in clear natural English."
            )
            msgs = [{"role": "system", "content": f"{BILINGUAL_SYSTEM_PROMPT}\n{lang_directive}\nAuthorized context:\n{context_summary}"}]
            for h in history[-6:]:
                msgs.append({"role": h.role, "content": h.text})
            msgs.append({"role": "user", "content": message})
            resp = httpx.post(
                "https://api.openai.com/v1/chat/completions",
                headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                json={"model": settings.OPENAI_MODEL, "messages": msgs, "temperature": 0.4, "max_tokens": 600},
                timeout=15.0,
            )
            if resp.status_code == 200:
                text = resp.json()["choices"][0]["message"]["content"]
                if text:
                    return text.strip(), f"openai:{settings.OPENAI_MODEL}"
        except Exception:
            pass

    return None


@router.post("/chat")
def chat_with_assistant(
    payload: ChatRequest,
    user: Optional[User] = Depends(_optional_user),
    db: Session = Depends(get_db),
):
    target_lang, detected_lang = _resolve_response_language(payload.language, payload.message)
    intent = _classify_intent(payload.message, payload.history)

    family = None
    assessment = None
    apps = []
    if user and user.role == "citizen" and user.citizen_profile:
        family = db.query(Family).filter(Family.citizen_id == user.citizen_profile.id).first()
        if family:
            assessment = get_latest_assessment(db, family.id)
            apps = db.query(Application).filter(Application.family_id == family.id).all()

    total_schemes = db.query(WelfareScheme).filter(WelfareScheme.is_active.is_(True)).count()

    # Build authorized context summary (never includes unauthenticated PII)
    ctx_parts = [f"West Godavari District, Andhra Pradesh. Active schemes: {total_schemes}."]
    if family:
        ctx_parts.append(
            f"Logged-in family code: {family.family_code}, Mandal: {family.mandal}, "
            f"Confirmed: {family.citizen_confirmed}, Verification: {family.verification_status}."
        )
        if assessment:
            ctx_parts.append(f"NAYANA score: {assessment.total_score:.1f}/100 ({assessment.priority_tier}).")
        if apps:
            ctx_parts.append("Applications: " + "; ".join(f"{a.application_code} ({a.scheme.name}): {a.status}" for a in apps[:4]))

    # Try optional configured external LLM first
    llm_out = _try_external_llm(payload.message, target_lang, payload.history, "\n".join(ctx_parts))
    if llm_out:
        reply_text, provider = llm_out
        if target_lang == "te":
            suggestions = [
                "నా రేషన్ కార్డు నంబర్ ఎలా వెరిఫై చేయాలి?",
                "నాకు తగిన పథకాలు ఏవి?",
                "నా దరఖాస్తు స్థితి ఏంటి?",
            ]
            links = [{"label": "పథకాలు చూడండి", "to": "/schemes"}, {"label": "అర్హత తనిఖీ", "to": "/check-eligibility"}]
        else:
            suggestions = ["Which schemes may suit my family?", "How do I track my application?", "Explain ration card requirements"]
            links = [{"label": "Browse Schemes", "to": "/schemes"}, {"label": "Check Eligibility", "to": "/check-eligibility"}]
        return {
            "reply": reply_text,
            "language": target_lang,
            "detected_language": detected_lang,
            "selected_language": payload.language,
            "provider": provider,
            "suggestions": suggestions,
            "links": links,
        }

    # --- Built-in Bilingual Context-Aware Conversational Engine ---
    is_te = target_lang == "te"
    provider = "nyayasetu_bilingual_engine"

    if intent == "amount_guardrail":
        if is_te:
            return {
                "reply": (
                    "న్యాయసేతులో పౌరులను ఎంత సబ్సిడీ డబ్బు కావాలని అడగడం లేదా ఎంచుకోమని చెప్పడం జరగదు. "
                    "మీరు మీ కుటుంబ వివరాలను సరిగ్గా నమోదు చేసి తగిన సంక్షేమ పథకాలకు దరఖాస్తు చేస్తే చాలు. "
                    "నయన (NAYANA) AI మీ కుటుంబ అవసరాలను బహుళ కోణాల్లో విశ్లేషించి ప్రాధాన్యతను సూచిస్తుంది. "
                    "తుది కేటాయింపును పశ్చిమ గోదావరి ప్రభుత్వ సంక్షేమ అధికారులు పత్రాలు పరిశీలించి, బడ్జెట్ మరియు నిబంధనల ప్రకారం నిర్ణయిస్తారు."
                ),
                "language": target_lang,
                "detected_language": detected_lang,
                "selected_language": payload.language,
                "provider": provider,
                "suggestions": ["నా కుటుంబానికి తగిన పథకాలు ఏవి?", "NAYANA స్కోర్ ఎలా లెక్కిస్తారు?", "నా దరఖాస్తు స్థితిని ఎలా చూడాలి?"],
                "links": [{"label": "సంక్షేమ పథకాలు చూడండి", "to": "/schemes"}],
            }
        return {
            "reply": (
                "NyayaSetu does not ask citizens to request or choose a subsidy amount. "
                "Instead, share accurate household details and apply for suitable schemes. "
                "NAYANA AI evaluates multidimensional vulnerability, and authorized West Godavari government "
                "welfare officers verify documents and decide final allocations based on scheme rules and available budgets."
            ),
            "language": target_lang,
            "detected_language": detected_lang,
            "selected_language": payload.language,
            "provider": provider,
            "suggestions": ["Which schemes may suit my family?", "How does AI vulnerability scoring work?", "How do I track my application?"],
            "links": [{"label": "Browse Welfare Schemes", "to": "/schemes"}],
        }

    if intent == "pwbd":
        if is_te:
            cats = "\n".join(f"• {c['label']}: {', '.join(c['types'])}" for c in PWBD_CATEGORIES)
            return {
                "reply": (
                    "మీ కుటుంబంలో ఎవరికైనా దివ్యాంగుతనం (PwBD) ఉంటే, కుటుంబ నమోదులోని **దశ 4 (PwBD & UDID)** లో **అవును (Yes)** అని ఎంచుకుని ప్రతి సభ్యుని వివరాలను వేరువేరుగా నమోదు చేయండి:\n"
                    f"{cats}\n\n"
                    "దయచేసి **UDID నంబర్**, సర్టిఫికేట్‌లోని **వైకల్య శాతం**, మరియు **UDID కార్డు ప్రతిని (PDF/JPG/PNG, గరిష్టంగా 5 MB)** అప్‌లోడ్ చేయండి. "
                    "గమనిక: పత్రం అప్‌లోడ్ చేసిన వెంటనే అది ధృవీకరించబడినట్లు కాదు—ప్రభుత్వ అధికారి పరిశీలించే వరకు అది **పెండింగ్** స్థితిలోనే ఉంటుంది. ఇంకా ఏమైనా సహాయం కావాలా?"
                ),
                "language": target_lang,
                "detected_language": detected_lang,
                "selected_language": payload.language,
                "provider": provider,
                "suggestions": ["కుటుంబ నమోదుకు వెళ్లండి", "వైద్య ధృవీకరణ పత్రం ఎలా అప్‌లోడ్ చేయాలి?", "నాకు తగిన పథకాలు ఏవి?"],
                "links": [{"label": "కుటుంబ నమోదు తెరవండి", "to": "/citizen/family"}],
            }
        cats = "\n".join(f"• {c['label']}: {', '.join(c['types'])}" for c in PWBD_CATEGORIES)
        return {
            "reply": (
                "If any family member has a benchmark disability (PwBD), select **Yes** in Step 4 of Family Registration "
                "and add each affected member separately under one of the 5 official categories:\n"
                f"{cats}\n\n"
                "Please enter the **UDID number**, **disability percentage**, and upload the **UDID card (PDF/JPG/PNG, max 5 MB)**. "
                "Uploading marks the record *Pending* until an authorized welfare officer verifies it."
            ),
            "language": target_lang,
            "detected_language": detected_lang,
            "selected_language": payload.language,
            "provider": provider,
            "suggestions": ["Go to Family Registration", "Explain medical certificates", "Which schemes suit my family?"],
            "links": [{"label": "Open Family Registration", "to": "/citizen/family"}],
        }

    if intent == "medical":
        hosp_sample = ", ".join(h["name"] for h in AUTHORIZED_HOSPITALS[:5])
        if is_te:
            return {
                "reply": (
                    "కుటుంబ నమోదులోని **దశ 5 (వైద్య వివరాలు & పత్రాలు)** లో **అవును** అని ఎంచుకుని, "
                    "ముందుగా నమోదు చేసిన **కుటుంబ సభ్యుని పేరు**, ఆరోగ్య సమస్య, నిరంతర చికిత్స వివరాలు, "
                    "నెలవారీ వైద్య ఖర్చులు, మరియు పశ్చిమ గోదావరి ప్రభుత్వ ఆసుపత్రుల జాబితా నుండి సరైన ఆసుపత్రిని ఎంచుకోండి.\n\n"
                    f"**ప్రధాన ప్రభుత్వ ఆసుపత్రులు:** {hosp_sample}, అలాగే అకివీడు, ఆచంట, పెనుగొండ CHCలు మరియు అన్ని మండలాల PHCలు జాబితాలో అందుబాటులో ఉన్నాయి.\n\n"
                    "**ముఖ్యమైన గమనిక:** సర్టిఫికేట్ నంబర్ నమోదు చేయడం లేదా పత్రం అప్‌లోడ్ చేయడం వల్ల అది వెంటనే **Verified** కాదు. "
                    "అధీకృత ప్రభుత్వ సంక్షేమ అధికారి ఆసుపత్రి స్టాంప్, నంబర్ మరియు జారీ చేసిన అధికారి వివరాలను పరిశీలించిన తర్వాతే **VERIFIED** అని గుర్తిస్తారు."
                ),
                "language": target_lang,
                "detected_language": detected_lang,
                "selected_language": payload.language,
                "provider": provider,
                "suggestions": ["ధృవీకరణ స్థితులు ఏమిటి?", "రేషన్ కార్డు నంబర్ ఎలా వెరిఫై చేయాలి?", "నాకు తగిన ఆరోగ్య పథకాలు ఏవి?"],
                "links": [{"label": "వైద్య వివరాలు నమోదు చేయండి", "to": "/citizen/family"}],
            }
        return {
            "reply": (
                "In Step 5 of Family Registration, select **Yes** if any saved family member has an ongoing health condition. "
                "Choose the **affected family member** from your saved household members list, select the **government hospital** "
                "using the cascading West Godavari directory filters (State → District → Mandal → Hospital Type → Hospital Name), "
                "enter the **certificate number**, monthly medical expense, and upload PDF/JPG/PNG documents.\n\n"
                f"**Confirmed secondary facilities:** {hosp_sample}, plus CHCs in Akividu, Achanta, and Penugonda, along with mandal PHCs/UPHCs.\n\n"
                "**Important:** Entering a certificate number or uploading a file keeps the status as **PENDING_VERIFICATION** — "
                "only an authorized government officer can mark it **VERIFIED** or **REJECTED**."
            ),
            "language": target_lang,
            "detected_language": detected_lang,
            "selected_language": payload.language,
            "provider": provider,
            "suggestions": ["What are the verification statuses?", "Which schemes suit my family?", "How does confirmation work?"],
            "links": [{"label": "Register Medical Details", "to": "/citizen/family"}],
        }

    if intent == "ration":
        if is_te:
            return {
                "reply": (
                    "మీ **రేషన్ కార్డు నంబర్‌ను** నమోదు చేసి వెరిఫికేషన్ ప్రక్రియను పూర్తి చేయవచ్చు:\n"
                    "• **దశ 3 (రేషన్ కార్డు / ఆదాయ ధృవీకరణ పత్రం)** కు వెళ్లండి.\n"
                    "• మీ రేషన్ కార్డు రకం (**వైట్, పింక్, ఎల్లో, అన్నపూర్ణ లేదా ఇతర**) ఎంచుకుని **రేషన్ కార్డు నంబర్‌ను తప్పనిసరిగా నమోదు చేయండి** — ఇది నమోదు చేయకుండా తదుపరి దశకు వెళ్లడం కుదరదు.\n"
                    "• **ఆదాయ ధృవీకరణ పత్రం (Income Certificate)** నంబర్ మరియు అప్‌లోడ్ రెండూ **ఐచ్ఛికం (Optional)**. మీ వద్ద ఉన్నట్లయితే PDF, JPG లేదా PNG ఫార్మాట్‌లో అప్‌లోడ్ చేయవచ్చు.\n"
                    "• పింక్ రేషన్ కార్డు ఉన్నప్పటికీ, నయన AI మీ వైద్య ఖర్చులు, ఆధారపడినవారు మరియు కుటుంబ పరిస్థితులను పూర్తిగా పరిశీలిస్తుంది. మీరు ఇప్పటికే మీ కార్డు నంబర్ నమోదు చేశారా?"
                ),
                "language": target_lang,
                "detected_language": detected_lang,
                "selected_language": payload.language,
                "provider": provider,
                "suggestions": ["నేను సబ్సిడీకి అర్హుడినా?", "పత్రాలు ఎలా అప్‌లోడ్ చేయాలి?", "నా దరఖాస్తు స్థితి ఏంటి?"],
                "links": [{"label": "రేషన్ కార్డు నమోదు చేయండి", "to": "/citizen/family"}],
            }
        return {
            "reply": (
                "To register and verify your Ration Card:\n"
                "• Open **Step 3 (Ration Card / Income Certificate)** in Family Registration.\n"
                "• Select your card type (**White, Pink, Yellow, Annapurna, or Other**) and enter your **Ration Card Number — this field is strictly mandatory (*)** to proceed to the next step.\n"
                "• Below it, **Income Certificate Number** and **Income Certificate upload (PDF/JPG/PNG)** are **optional** — you may proceed without them or attach them if available.\n"
                "• Even with a Pink ration card, NAYANA evaluates your *complete* household vulnerability (medical expenses, dependents, single earner, disability) rather than card colour alone."
            ),
            "language": target_lang,
            "detected_language": detected_lang,
            "selected_language": payload.language,
            "provider": provider,
            "suggestions": ["How do I upload documents?", "Check suitable schemes", "How does final confirmation work?"],
            "links": [{"label": "Open Family Registration", "to": "/citizen/family"}],
        }

    if intent == "track":
        if is_te:
            status_note = ""
            if apps:
                lines = [
                    f"• **{a.application_code}** ({a.scheme.name}): స్థితి = **{a.status}**, ధృవీకరణ = **{a.verification_result.upper()}**"
                    for a in apps[:5]
                ]
                status_note = "\n\n**మీ ఖాతాలోని ప్రస్తుత దరఖాస్తులు:**\n" + "\n".join(lines)
            elif user and user.role == "citizen":
                status_note = "\n\nమీరు ఇంకా ఏ సంక్షేమ పథకానికి దరఖాస్తు చేయలేదు."
            return {
                "reply": (
                    "మీ డ్యాష్‌బోర్డ్‌లోని **దరఖాస్తు స్థితి (Application Status)** పేజీలో ప్రతి దరఖాస్తును మూడు దశలలో ట్రాక్ చేయవచ్చు:\n"
                    "1. **సమర్పించబడింది (Submitted)** — మీరు వివరాలను నిర్ధారించి దరఖాస్తు చేశారు.\n"
                    "2. **ప్రభుత్వ ధృవీకరణ పెండింగ్‌లో ఉంది** — పశ్చిమ గోదావరి సంక్షేమ అధికారి పరిశీలనలో ఉంది.\n"
                    "3. **ధృవీకరణ ఫలితం** — **Verified**, **Pending**, లేదా **Mismatch** (సవరణ కారణంతో సహా).\n\n"
                    "AI విశ్లేషణ ఎప్పుడూ మీ దరఖాస్తును స్వయంగా **Verified** అని మార్చదు—అధీకృత అధికారి మాత్రమే నిర్ధారిస్తారు."
                    + status_note
                ),
                "language": target_lang,
                "detected_language": detected_lang,
                "selected_language": payload.language,
                "provider": provider,
                "suggestions": ["మిస్‌మ్యాచ్‌ను ఎలా సవరించాలి?", "నేను సబ్సిడీకి అర్హుడినా?", "కొత్త పథకానికి ఎలా దరఖాస్తు చేయాలి?"],
                "links": [{"label": "దరఖాస్తు స్థితిని చూడండి", "to": "/citizen/applications"}],
            }
        status_note = ""
        if apps:
            lines = [
                f"• **{a.application_code}** ({a.scheme.name}): Stage = *{a.verification_stage.replace('_', ' ').title()}*, Verification = **{a.verification_result.upper()}**, Status = *{a.status}*"
                for a in apps[:5]
            ]
            status_note = "\n\n**Your Current Applications (from your account):**\n" + "\n".join(lines)
        elif user and user.role == "citizen":
            status_note = "\n\nYou have not submitted any scheme applications yet."
        return {
            "reply": (
                "You can check your application status in your citizen dashboard across **three distinct stages**:\n"
                "1. **Submitted** — You completed and confirmed your application.\n"
                "2. **Pending Government Verification** — Awaiting West Godavari welfare officer review.\n"
                "3. **Government Verification Result** — **Verified**, **Pending**, or **Mismatch** (with correction instructions).\n\n"
                "AI assessment *never* sets your government verification status to Verified—only an authorized officer can."
                + status_note
            ),
            "language": target_lang,
            "detected_language": detected_lang,
            "selected_language": payload.language,
            "provider": provider,
            "suggestions": ["How do I fix a mismatch?", "How do I apply for a scheme?", "Which schemes suit my family?"],
            "links": [{"label": "Track Applications", "to": "/citizen/applications"}],
        }

    if intent == "eligibility":
        if is_te:
            rec_text = ""
            if family:
                recs = recommend_suitable_schemes(db, family)
                if recs:
                    lines = [f"• **{r['name']}** ({r['category']}) — {r['reason']}" for r in recs[:5]]
                    rec_text = f"\n\n**మీ కుటుంబ వివరాల ఆధారంగా ({family.family_code}) తగిన పథకాలు (అధికారి ధృవీకరణకు లోబడి):**\n" + "\n".join(lines)
            return {
                "reply": (
                    "మీ సబ్సిడీ అర్హతను తెలుసుకోవడానికి మీ రేషన్ కార్డు వివరాలు మరియు సంబంధిత కుటుంబ వివరాలను పరిశీలించవచ్చు. "
                    "మీ డ్యాష్‌బోర్డ్‌లో అర్హత స్థితిని కూడా చూడవచ్చు.\n\n"
                    f"ప్రస్తుతం న్యాయసేతులో **{total_schemes} సంక్షేమ పథకాలు** అందుబాటులో ఉన్నాయి — "
                    "ఆరోగ్యశ్రీ (Dr. NTR Vaidya Seva), తల్లికి వందనం, NTR భరోసా పింఛన్లు, దీపం 2.0, అన్నదాత సుఖీభవ, PM ఆవాస్ యోజన, "
                    "మరియు దివ్యాంగుల సహాయ పథకాలు ఇందులో ఉన్నాయి."
                    + rec_text
                    + "\n\nమీరు ఏ పథకం గురించి మరింత తెలుసుకోవాలనుకుంటున్నారు?"
                ),
                "language": target_lang,
                "detected_language": detected_lang,
                "selected_language": payload.language,
                "provider": provider,
                "suggestions": ["నా రేషన్ కార్డు నంబర్ ఎలా వెరిఫై చేయాలి?", "నా దరఖాస్తు స్థితిని ఎలా చూడాలి?", "NAYANA స్కోర్ ఎలా లెక్కిస్తారు?"],
                "links": [{"label": "అర్హత తనిఖీ", "to": "/check-eligibility"}, {"label": "అన్ని పథకాలు చూడండి", "to": "/schemes"}],
            }
        if family:
            recs = recommend_suitable_schemes(db, family)
            if recs:
                lines = [f"• **{r['name']}** (*{r['category']}*) — {r['reason']}" for r in recs[:5]]
                return {
                    "reply": (
                        f"You can check your subsidy eligibility through the citizen dashboard. "
                        f"Based on your family profile (**{family.family_code}**, {family.mandal or 'West Godavari'}), "
                        "these schemes appear potentially suitable (subject to official officer verification):\n\n"
                        + "\n".join(lines)
                    ),
                    "language": target_lang,
                    "detected_language": detected_lang,
                    "selected_language": payload.language,
                    "provider": provider,
                    "suggestions": ["How do I apply for a scheme?", "What documents do I need?", "Check my application status"],
                    "links": [{"label": "View All Schemes", "to": "/schemes"}, {"label": "Apply Now", "to": "/citizen/apply"}],
                }
        return {
            "reply": (
                f"You can check your subsidy eligibility through the citizen dashboard or the public Eligibility Checker. "
                f"NyayaSetu lists **{total_schemes} welfare schemes** covering Food Security, Healthcare (Dr. NTR Vaidya Seva), "
                "Education (Talliki Vandanam & Scholarships), Pensions (NTR Bharosa), Housing (PMAY), Clean Energy (Deepam 2.0), "
                "Agriculture (Annadata Sukhibhava), Disability Welfare (ADIP / DDRS), and Employment (MGNREGA / PM-SVANidhi)."
            ),
            "language": target_lang,
            "detected_language": detected_lang,
            "selected_language": payload.language,
            "provider": provider,
            "suggestions": ["How do I register?", "Explain ration card requirements", "Explain PwBD & UDID"],
            "links": [{"label": "Explore Full Scheme Catalogue", "to": "/schemes"}, {"label": "Check Eligibility", "to": "/check-eligibility"}],
        }

    if intent == "score":
        if is_te:
            extra = ""
            if assessment:
                extra = f"\n\n**మీ ప్రస్తుత నిర్ధారిత స్కోర్ ({family.family_code}):** **{assessment.total_score:.1f}/100 ({assessment.priority_tier})**"
            return {
                "reply": (
                    "నయన (NAYANA) AI కేవలం ఆదాయాన్ని మాత్రమే కాకుండా మీ కుటుంబ **పూర్తి పరిస్థితులను** విశ్లేషిస్తుంది:\n"
                    "• ఆదాయం మరియు సంపాదించే సభ్యుల భారం (22%)\n"
                    "• వైద్య ఖర్చులు మరియు దీర్ఘకాలిక చికిత్స (20%)\n"
                    "• పిల్లలు మరియు వృద్ధుల ఆధారపడే భారం (16%)\n"
                    "• ఉపాధి స్థిరత్వం (13%)\n"
                    "• దివ్యాంగుతనం (PwBD) సహాయ అవసరాలు (12%)\n"
                    "• గృహ మరియు పారిశుధ్య పరిస్థితి (9%)\n"
                    "• ఇప్పటికే పొందుతున్న పథకాలు (5%) & కుటుంబ పరిమాణం (3%)\n\n"
                    "ఇది కేవలం పారదర్శక సూచన మాత్రమే—తుది నిర్ణయం ఎప్పుడూ ప్రభుత్వ అధికారిదే."
                    + extra
                ),
                "language": target_lang,
                "detected_language": detected_lang,
                "selected_language": payload.language,
                "provider": provider,
                "suggestions": ["నేను సబ్సిడీకి అర్హుడినా?", "నా దరఖాస్తు స్థితి ఏంటి?", "నా వివరాలు ఎలా అప్‌డేట్ చేయాలి?"],
                "links": [{"label": "అర్హత తనిఖీ", "to": "/check-eligibility"}],
            }
        extra = ""
        if assessment:
            extra = f"\n\nYour latest confirmed assessment for **{family.family_code}**: **{assessment.total_score:.1f}/100 ({assessment.priority_tier})** — {assessment.explanation_summary}"
        return {
            "reply": (
                "NAYANA evaluates **complete household circumstances** rather than income alone:\n"
                "• Financial capacity vs. earning members & single-earner burden (22%)\n"
                "• Medical expenses & long-term treatment (20%)\n"
                "• Dependency burden: children & elderly per earner (16%)\n"
                "• Employment stability (13%)\n"
                "• Disability-related PwBD support needs (12%)\n"
                "• Housing & sanitation conditions (9%)\n"
                "• Existing government benefits gap (5%) & Household scale (3%)\n\n"
                "AI provides transparent recommendations only — final decisions remain with West Godavari welfare officers."
                + extra
            ),
            "language": target_lang,
            "detected_language": detected_lang,
            "selected_language": payload.language,
            "provider": provider,
            "suggestions": ["Which schemes suit my family?", "Track my application", "How do I update details?"],
            "links": [{"label": "Check Eligibility", "to": "/check-eligibility"}],
        }

    if intent == "register":
        if is_te:
            return {
                "reply": (
                    "**న్యాయసేతులో మీ కుటుంబాన్ని నమోదు చేసుకునే విధానం:**\n"
                    "1. పౌర ఖాతా సృష్టించి మీ ప్రత్యేక **Person ID** పొందండి.\n"
                    "2. **5-దశల కుటుంబ నమోదును** పూర్తి చేయండి: ప్రాథమిక & పశ్చిమ గోదావరి ప్రాంత వివరాలు → ఆర్థిక & ఆధారపడినవారు → **రేషన్ కార్డు నంబర్ (తప్పనిసరి)** & ఐచ్ఛిక ఆదాయ సర్టిఫికేట్ → PwBD & UDID → వైద్య వివరాలు & ప్రభుత్వ ఆసుపత్రి ఎంపిక.\n"
                    "3. **దశ 6 (తుది సమీక్ష & నిర్ధారణ)** లో ప్రతి వివరాలను సరిచూసుకుని **Confirm and Proceed** నొక్కండి.\n"
                    "4. నిర్ధారణ తర్వాతే NAYANA AI మీ ప్రాధాన్యత స్కోర్‌ను లెక్కిస్తుంది.\n"
                    "5. తగిన పథకాలకు దరఖాస్తు చేసి మీ డ్యాష్‌బోర్డ్‌లో ట్రాక్ చేయండి. నేను ఏదైనా దశలో సహాయం చేయమంటారా?"
                ),
                "language": target_lang,
                "detected_language": detected_lang,
                "selected_language": payload.language,
                "provider": provider,
                "suggestions": ["రేషన్ కార్డు వివరాలు చెప్పండి", "వైద్య ధృవీకరణ గురించి చెప్పండి", "నాకు తగిన పథకాలు ఏవి?"],
                "links": [{"label": "పౌర నమోదు", "to": "/register/citizen"}, {"label": "కుటుంబ నమోదు", "to": "/citizen/family"}],
            }
        return {
            "reply": (
                "Here is the complete **NyayaSetu Citizen Journey**:\n"
                "1. Create a citizen account to receive your unique Person ID.\n"
                "2. Complete the **5-step Family Registration** (Basic & West Godavari location → Financial & dependents → Mandatory Ration Card Number & optional Income Certificate → PwBD & UDID → Medical conditions, saved family member & government hospital).\n"
                "3. Review **every detail** on **Step 6: Review & Confirm** and click **Confirm and Proceed**.\n"
                "4. Only after confirmation does NAYANA AI generate your vulnerability score and priority tier.\n"
                "5. Apply for suitable schemes and track officer verification status."
            ),
            "language": target_lang,
            "detected_language": detected_lang,
            "selected_language": payload.language,
            "provider": provider,
            "suggestions": ["Explain ration card requirements", "What are the 5 PwBD categories?", "Show West Godavari hospitals"],
            "links": [{"label": "Register as Citizen", "to": "/register/citizen"}, {"label": "Family Registration", "to": "/citizen/family"}],
        }

    # Greeting or Default
    if is_te:
        return {
            "reply": (
                "నమస్కారం! నేను **నయనబాట్ (NayanaBot)** — పశ్చిమ గోదావరి జిల్లా, ఆంధ్రప్రదేశ్ **న్యాయసేతు AI సంక్షేమ సహాయకుడిని**.\n\n"
                "కుటుంబ నమోదు, రేషన్ కార్డు వెరిఫికేషన్, PwBD & UDID వివరాలు, వైద్య ధృవీకరణ పత్రాలు, ప్రభుత్వ సంక్షేమ పథకాలు, "
                "అర్హత తనిఖీ మరియు దరఖాస్తు స్థితిని తెలుసుకోవడంలో నేను మీకు తెలుగులో మరియు ఇంగ్లీష్‌లో సహాయం చేయగలను.\n\n"
                "ఈరోజు మీకు ఏ సహాయం కావాలి?"
            ),
            "language": target_lang,
            "detected_language": detected_lang,
            "selected_language": payload.language,
            "provider": provider,
            "suggestions": [
                "నేను సబ్సిడీకి అర్హుడినా?",
                "నా రేషన్ కార్డు నంబర్ ఎలా వెరిఫై చేయాలి?",
                "నా దరఖాస్తు స్థితిని ఎలా చూడాలి?",
                "వైద్య ధృవీకరణ పత్రం ఎలా అప్‌లోడ్ చేయాలి?",
            ],
            "links": [{"label": "పథకాలు చూడండి", "to": "/schemes"}, {"label": "అర్హత తనిఖీ", "to": "/check-eligibility"}],
        }

    return {
        "reply": (
            "Hello! I am **NayanaBot**, the **NyayaSetu AI Welfare Assistant** for **West Godavari District, Andhra Pradesh**. "
            "I can converse with you in both **English** and **తెలుగు (Telugu)** to help with family registration, "
            "ration card & optional income certificate details, PwBD & UDID, medical certificate uploads, welfare schemes, "
            "eligibility checks, and application tracking.\n\n"
            "What would you like help with today?"
        ),
        "language": target_lang,
        "detected_language": detected_lang,
        "selected_language": payload.language,
        "provider": provider,
        "suggestions": [
            "How do I register my ration card?",
            "Which schemes may suit my family?",
            "How do I check my subsidy eligibility?",
            "How are medical certificates verified?",
        ],
        "links": [{"label": "Browse Schemes", "to": "/schemes"}, {"label": "Check Eligibility", "to": "/check-eligibility"}],
    }
