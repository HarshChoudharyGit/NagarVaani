import re
import json
import logging
from typing import Dict, Any, List, Optional
from app.core.config import settings

logger = logging.getLogger(__name__)

# Predefined Civic Categories & Responsible Departments
CATEGORIES_MAP = {
    "streetlight": {
        "title": "Streetlight",
        "department": "Electrical & Lighting Department",
        "keywords": ["streetlight", "street light", "light", "bijli", "khamba", "batti", "bulb", "pole", "andhera", "darkness", "tube light"],
        "default_priority": "medium"
    },
    "garbage": {
        "title": "Garbage Collection",
        "department": "Solid Waste Management Department",
        "keywords": ["garbage", "kachra", "kachde", "dustbin", "kuda", "safai", "waste", "trash", "malba", "litter"],
        "default_priority": "medium"
    },
    "road": {
        "title": "Road Damage & Potholes",
        "department": "Public Works Department (PWD)",
        "keywords": ["road", "sadak", "pothole", "potholes", "gaddha", "gaddhe", "tuta", "tuti sadak", "divider", "asphalt"],
        "default_priority": "high"
    },
    "water": {
        "title": "Water Leakage & Supply",
        "department": "Jal Sansthan / Water Works",
        "keywords": ["water", "paani", "leak", "leakage", "pipeline", "pipe", "supply", "drinking water", "tap", "nal"],
        "default_priority": "high"
    },
    "drainage": {
        "title": "Drainage & Sewerage",
        "department": "Drainage & Sewerage Board",
        "keywords": ["drainage", "naali", "nala", "sewer", "gutter", "overflow", "blockage", "jam", "badboo", "stagnant"],
        "default_priority": "high"
    },
    "sanitation": {
        "title": "Public Sanitation & Hygiene",
        "department": "Health & Sanitation Department",
        "keywords": ["sanitation", "shauchalay", "toilet", "hygiene", "mosquito", "dengue", "dawa", "fogging", "smell", "gandagi"],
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
                logger.info("Groq client initialized with model %s", self.groq_model)
            except Exception as e:
                logger.warning(f"Could not initialize Groq client: {e}")

    def analyze_complaint(self, transcript: str, language: str = "hi-IN") -> Dict[str, Any]:
        """
        Analyze transcript with Groq if key exists, otherwise fallback to deterministic analysis.
        """
        if self._client:
            try:
                return self._analyze_with_groq(transcript, language)
            except Exception as e:
                logger.warning(f"Groq API call failed ({e}). Falling back to deterministic engine.")
                return self._analyze_fallback(transcript, language, error_note=str(e))
        return self._analyze_fallback(transcript, language)

    def _analyze_with_groq(self, transcript: str, language: str) -> Dict[str, Any]:
        system_prompt = """You are NagarVaani, a multilingual civic complaint understanding assistant for Indian citizens.
Your task is to understand civic complaints expressed in Hindi, English, or Hinglish.

Extract the following fields in strictly valid JSON format:
{
  "category": "Streetlight" | "Garbage Collection" | "Road Damage & Potholes" | "Water Leakage & Supply" | "Drainage & Sewerage" | "Public Sanitation & Hygiene" | "Other Civic Issue",
  "description": "Clear, concise summary of the civic problem in English",
  "landmark": "string or null (e.g. Near Hanuman Mandir)",
  "area": "string or null (e.g. Civil Lines)",
  "city": "string or null (e.g. Prayagraj)",
  "duration": "string or null (e.g. 3 days)",
  "priority": "low" | "medium" | "high" | "urgent",
  "department": "Electrical & Lighting Department" | "Solid Waste Management Department" | "Public Works Department (PWD)" | "Jal Sansthan / Water Works" | "Drainage & Sewerage Board" | "Health & Sanitation Department" | "Municipal Administration",
  "language": "Hindi" | "English" | "Hinglish",
  "missing_fields": ["landmark" and/or "area" if not provided],
  "follow_up_question": "Short polite follow-up question in the speaker's language if landmark/area is missing, else null"
}

RULES:
1. Never invent missing information. Unknown fields must be null.
2. Preserve the factual meaning of the user's complaint.
3. If location/landmark is not mentioned, add "landmark" to missing_fields and construct a polite conversational follow_up_question (e.g., 'Kripya batayein yeh samasya kis landmark ya gali ke paas hai?').
4. Return ONLY valid JSON, no markdown codeblocks, no explanations.
"""
        response = self._client.chat.completions.create(
            model=self.groq_model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": f"User complaint transcript: {transcript}"}
            ],
            temperature=0.1,
            max_tokens=600,
            response_format={"type": "json_object"}
        )

        content = response.choices[0].message.content
        data = json.loads(content)
        data["processing_mode"] = "groq_llm"
        return data

    def _analyze_fallback(self, transcript: str, language: str, error_note: Optional[str] = None) -> Dict[str, Any]:
        """
        Deterministic, rule-based keyword & entity extraction engine.
        Always guarantees schema compliance even when offline or without API key.
        """
        text_lower = transcript.lower()

        # 1. Identify category
        detected_category = "Other Civic Issue"
        detected_dept = "Municipal Administration"
        priority = "medium"

        matched = False
        for cat_key, info in CATEGORIES_MAP.items():
            for kw in info["keywords"]:
                if kw in text_lower:
                    detected_category = info["title"]
                    detected_dept = info["department"]
                    priority = info["default_priority"]
                    matched = True
                    break
            if matched:
                break

        # 2. Extract landmark patterns
        landmark = None
        # Hindi postposition pattern: "Hanuman Mandir ke paas", "Gali ke saamne"
        hi_landmark = re.search(
            r'([A-Za-z0-9\s]+?)\s+(?:ke\s+paas|ke\s+saamne|ke\s+samne|ke\s+pichhe|ke\s+piche)',
            transcript,
            re.IGNORECASE
        )
        if hi_landmark:
            cand = hi_landmark.group(1).strip()
            # Clean leading stopwords like 'meri gali mein'
            cand = re.sub(r'^(?:(?:meri|humari|in|at|mein|me|gali|yeh)\s+)+', '', cand, flags=re.IGNORECASE).strip()
            if len(cand) > 2:
                landmark = f"Near {cand.title()}" if not cand.lower().startswith("near") else cand.title()

        # English preposition pattern: "near Hanuman Mandir"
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

        # Specific well-known landmark keyword matches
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
        elif "gali" in text_lower:
            # check if gali number or description
            gali_match = re.search(r'(gali\s+no\.?\s*\d+|meri gali|gali number\s*\d+)', text_lower)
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

        # 5. Determine description
        if detected_category == "Streetlight":
            description = f"Streetlight has been malfunctioning/out of order{' for ' + duration if duration else ''}."
        elif detected_category == "Garbage Collection":
            description = f"Garbage is overflowing and has not been cleared by collection vans."
        elif detected_category == "Road Damage & Potholes":
            description = f"Severe road damage/potholes posing danger to commuters and pedestrians."
        elif detected_category == "Water Leakage & Supply":
            description = f"Water pipeline leakage causing continuous loss of clean water and low pressure."
        elif detected_category == "Drainage & Sewerage":
            description = f"Clogged drainage/sewer overflow causing foul odor and waterlogging."
        elif detected_category == "Public Sanitation & Hygiene":
            description = f"Sanitation issue requiring immediate municipal cleaning and disinfection."
        else:
            description = transcript

        # 6. Check missing fields
        missing_fields: List[str] = []
        if not landmark and not area:
            missing_fields.append("landmark")

        # 7. Follow-up question if missing
        follow_up_question = None
        if "landmark" in missing_fields:
            if "hi" in language.lower() or any(w in text_lower for w in ["hai", "mein", "mera", "meri", "paas", "kharab"]):
                follow_up_question = "Kripya batayein yeh samasya kis landmark, gali ya mohalle ke paas hai?"
            else:
                follow_up_question = "Could you please specify the nearest landmark or street name for this issue?"

        # Detected language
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
            "processing_mode": "deterministic_fallback"
        }

ai_service = AIService()
