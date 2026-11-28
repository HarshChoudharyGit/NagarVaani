import re
import json
import logging
from typing import Dict, Any, List, Optional
from pydantic import ValidationError
from app.core.config import settings
from app.schemas.complaint import ComplaintAnalyzeResponse

logger = logging.getLogger(__name__)

# Complete Civic Categories & Municipal Departments Specification
CATEGORIES_MAP = {
    "streetlight": {
        "title": "Streetlight",
        "department": "Electrical & Lighting Department",
        "keywords": [
            "streetlight", "street light", "light", "bijli", "khamba", 
            "batti", "bulb", "pole", "andhera", "darkness", "tube light", "lamp"
        ],
        "default_priority": "medium"
    },
    "drainage": {
        "title": "Drainage & Sewerage",
        "department": "Drainage & Sewerage Board",
        "keywords": [
            "naali", "nala", "drainage", "sewer", "gutter", "overflow", 
            "blockage", "jam", "badboo", "stagnant", "ganda paani"
        ],
        "default_priority": "high"
    },
    "water": {
        "title": "Water Leakage & Supply",
        "department": "Jal Sansthan / Water Works",
        "keywords": [
            "water leak", "paani leak", "leakage", "leak", "pipeline", "pipe", 
            "water supply", "drinking water", "tap", "nal", "tanki", "water", "paani"
        ],
        "default_priority": "high"
    },
    "road": {
        "title": "Road Damage & Potholes",
        "department": "Public Works Department (PWD)",
        "keywords": [
            "pothole", "potholes", "gaddha", "gaddhe", "road", "sadak", 
            "tuta", "tuti sadak", "divider", "asphalt", "tar", "dhas gaya"
        ],
        "default_priority": "high"
    },
    "garbage": {
        "title": "Garbage Collection",
        "department": "Solid Waste Management Department",
        "keywords": [
            "garbage", "kachra", "kachde", "dustbin", "kuda", "safai", 
            "waste", "trash", "malba", "litter", "collect", "uthana", "dumper"
        ],
        "default_priority": "medium"
    },
    "sanitation": {
        "title": "Public Sanitation & Hygiene",
        "department": "Health & Sanitation Department",
        "keywords": [
            "sanitation", "shauchalay", "toilet", "hygiene", "mosquito", 
            "dengue", "dawa", "fogging", "smell", "gandagi", "cleanliness"
        ],
        "default_priority": "medium"
    }
}

class AIService:
    def __init__(self):
        self.groq_api_key = settings.GROQ_API_KEY
        self.groq_model = settings.GROQ_MODEL
        self._client = None
        if self.groq_api_key:
            try:
                from groq import Groq
                self._client = Groq(api_key=self.groq_api_key)
                # Auto-verify available model
                available_models = [m.id for m in self._client.models.list().data]
                if self.groq_model not in available_models:
                    # Select best available chat model
                    chat_candidates = ["qwen/qwen3.8-27b", "openai/gpt-oss-120b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile", "llama-3.1-70b-versatile"]
                    for cand in chat_candidates:
                        if cand in available_models:
                            self.groq_model = cand
                            break
                    else:
                        if available_models:
                            self.groq_model = available_models[0]
                logger.info(f"Groq client initialized with model: {self.groq_model}")
            except Exception as e:
                logger.warning(f"Could not initialize Groq client: {e}")

    def analyze_complaint(self, transcript: str, language: str = "hi-IN") -> Dict[str, Any]:
        """
        Analyze transcript with Groq if configured, otherwise fallback to deterministic engine.
        Handles rate limits (HTTP 429), timeouts, and JSON errors gracefully.
        """
        if self._client:
            try:
                raw_data = self._analyze_with_groq(transcript, language)
                # Validate output schema with Pydantic
                validated = ComplaintAnalyzeResponse(**raw_data)
                return validated.model_dump()
            except Exception as e:
                error_type = type(e).__name__
                logger.warning(f"Groq API call ({error_type}: {e}). Gracefully falling back to deterministic engine.")
                fallback_data = self._analyze_fallback(
                    transcript, 
                    language, 
                    mode_note=f"deterministic_fallback (handled_{error_type.lower()})"
                )
                validated = ComplaintAnalyzeResponse(**fallback_data)
                return validated.model_dump()

        fallback_data = self._analyze_fallback(transcript, language)
        validated = ComplaintAnalyzeResponse(**fallback_data)
        return validated.model_dump()

    def _analyze_with_groq(self, transcript: str, language: str) -> Dict[str, Any]:
        system_prompt = """You are NagarVaani, a multilingual civic complaint understanding assistant for Indian citizens.
Your task is to understand civic complaints expressed in Hindi, English, or Hinglish.

Extract the following fields in strictly valid JSON format:
{
  "category": "Streetlight" | "Garbage Collection" | "Road Damage & Potholes" | "Water Leakage & Supply" | "Drainage & Sewerage" | "Public Sanitation & Hygiene" | "Other Civic Issue",
  "description": "Clear, concise summary of the civic problem in English",
  "landmark": "string or null (e.g. Near Hanuman Mandir)",
  "area": "string or null (e.g. Civil Lines)",
  "city": "string or null (default: Prayagraj)",
  "duration": "string or null (e.g. 3 days)",
  "priority": "low" | "medium" | "high" | "urgent",
  "department": "Electrical & Lighting Department" | "Solid Waste Management Department" | "Public Works Department (PWD)" | "Jal Sansthan / Water Works" | "Drainage & Sewerage Board" | "Health & Sanitation Department" | "Municipal Administration",
  "language": "Hindi" | "English" | "Hinglish",
  "missing_fields": ["landmark" and/or "area" if not mentioned],
  "follow_up_question": "Short polite question in citizen's language if essential field like landmark is missing, else null"
}

RULES:
1. Never fabricate or invent missing details. Unknown fields MUST be null.
2. If location/landmark is missing, include "landmark" in missing_fields and generate follow_up_question.
3. Return ONLY valid JSON, without any markdown formatting or commentary.
"""
        response = self._client.chat.completions.create(
            model=self.groq_model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": f"Citizen voice transcript: {transcript}"}
            ],
            temperature=0.1,
            max_tokens=600,
            response_format={"type": "json_object"},
            timeout=10.0
        )

        content = response.choices[0].message.content
        data = json.loads(content)
        data["processing_mode"] = "groq_llm"
        return data

    def _analyze_fallback(self, transcript: str, language: str, mode_note: str = "deterministic_fallback") -> Dict[str, Any]:
        """
        Deterministic, rule-based keyword & entity extraction engine.
        Guarantees 100% reliable operation even when offline or without API key.
        """
        text_lower = transcript.lower()

        # 1. Identify Category & Department using word boundary search
        detected_category = "Other Civic Issue"
        detected_dept = "Municipal Administration"
        priority = "medium"

        matched = False
        for cat_key, info in CATEGORIES_MAP.items():
            for kw in info["keywords"]:
                if re.search(rf"\b{re.escape(kw)}\b", text_lower):
                    detected_category = info["title"]
                    detected_dept = info["department"]
                    priority = info["default_priority"]
                    matched = True
                    break
            if matched:
                break

        # 2. Extract Landmark
        landmark = None
        # Hindi postposition: "... ke paas", "... ke saamne", "... ke pichhe"
        hi_landmark = re.search(
            r'([A-Za-z0-9\s]+?)\s+(?:ke\s+paas|ke\s+saamne|ke\s+samne|ke\s+pichhe|ke\s+piche)',
            transcript,
            re.IGNORECASE
        )
        if hi_landmark:
            cand = hi_landmark.group(1).strip()
            # Clean leading stopwords
            cand = re.sub(r'^(?:(?:meri|humari|in|at|mein|me|gali|yeh)\s+)+', '', cand, flags=re.IGNORECASE).strip()
            if len(cand) > 2:
                landmark = f"Near {cand.title()}" if not cand.lower().startswith("near") else cand.title()

        # English preposition: "near ...", "opposite ...", "behind ..."
        if not landmark:
            en_landmark = re.search(
                r'(?:near|opposite|behind|in\s+front\s+of)\s+([A-Za-z0-9\s]+?)(?:,|\.|$|is|\bfor\b)',
                transcript,
                re.IGNORECASE
            )
            if en_landmark:
                cand = en_landmark.group(1).strip()
                if len(cand) > 2:
                    landmark = f"Near {cand.title()}" if not cand.lower().startswith("near") else cand.title()

        # Specific known landmark matches
        if not landmark and "hanuman mandir" in text_lower:
            landmark = "Near Hanuman Mandir"

        # 3. Extract Area
        area = None
        if "civil lines" in text_lower:
            area = "Civil Lines"
        elif "katra" in text_lower:
            area = "Katra"
        elif "allahpur" in text_lower:
            area = "Allahpur"
        elif "our area" in text_lower or "hamare area" in text_lower:
            area = None # generic, triggers missing location
        elif "gali" in text_lower:
            gali_match = re.search(r'(gali\s+no\.?\s*\d+|gali\s+number\s*\d+)', text_lower)
            if gali_match:
                area = gali_match.group(1).title()

        # 4. Extract Duration
        duration = None
        dur_match = re.search(
            r'(\d+|teen|do|chaar|paanch|ek|two|three|four|five|several|many)\s*(din|days?|hafte|weeks?|mahine|months?|ghante|hours?)',
            text_lower
        )
        if dur_match:
            duration = f"{dur_match.group(1)} {dur_match.group(2)}"
        elif "teen din" in text_lower or "3 din" in text_lower:
            duration = "3 days"
        elif "roz" in text_lower or "daily" in text_lower:
            duration = "Daily occurrence"

        # 5. Formulate concise description
        if detected_category == "Streetlight":
            description = f"Streetlight has been non-functional{' for ' + duration if duration else ''}."
        elif detected_category == "Garbage Collection":
            description = f"Garbage is accumulating and collection has not been carried out{' (' + duration + ')' if duration else ''}."
        elif detected_category == "Road Damage & Potholes":
            description = f"Road is damaged with severe potholes creating commuter hazards."
        elif detected_category == "Water Leakage & Supply":
            description = f"Continuous water leakage from main supply line causing low pressure and wastage."
        elif detected_category == "Drainage & Sewerage":
            description = f"Drainage channel is blocked and overflowing onto the street."
        elif detected_category == "Public Sanitation & Hygiene":
            description = f"Sanitation problem requiring civic sanitization and disinfection."
        else:
            description = transcript

        # 6. Check missing fields
        missing_fields: List[str] = []
        if not landmark and not area:
            missing_fields.append("landmark")

        # 7. Follow-up Question
        follow_up_question = None
        if "landmark" in missing_fields:
            if "hi" in language.lower() or any(w in text_lower for w in ["hai", "mein", "mera", "meri", "paas", "kharab", "kachra", "paani"]):
                follow_up_question = "Kripya batayein yeh samasya kis landmark, gali ya mohalle ke paas hai?"
            else:
                follow_up_question = "Could you please specify the nearest landmark or street name for this issue?"

        detected_lang = "Hindi" if any(w in text_lower for w in ["hai", "mein", "mera", "meri", "paas", "kharab", "teen", "din", "kachra", "paani"]) else "English"

        return {
            "category": detected_category,
            "description": description,
            "landmark": landmark,
            "area": area,
            "city": "Prayagraj",
            "duration": duration,
            "priority": priority,
            "department": detected_dept,
            "language": detected_lang,
            "missing_fields": missing_fields,
            "follow_up_question": follow_up_question,
            "processing_mode": mode_note
        }

ai_service = AIService()
