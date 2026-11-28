from typing import Dict, Any, Optional
from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter(prefix="/welfare", tags=["Welfare Assistant"])

class WelfareInquiryRequest(BaseModel):
    query: str = Field(..., description="Welfare scheme query e.g. 'Main ration card ke liye eligible hoon kya?'")
    language: Optional[str] = "hi-IN"

# Verified Indian welfare schemes summary data
SCHEMES_KNOWLEDGE = [
    {
        "name": "PM Awas Yojana (PMAY)",
        "keywords": ["awas", "ghar", "makaan", "housing", "pmay", "home"],
        "department": "Ministry of Housing and Urban Affairs",
        "description": "Financial assistance for pucca housing for economically weaker sections (EWS) and lower income groups (LIG).",
        "eligibility_highlights": [
            "Family must not own a pucca house anywhere in India",
            "Annual family income up to ₹3 Lakh for EWS, up to ₹6 Lakh for LIG",
            "Female household head required on property ownership"
        ],
        "documents": ["Aadhaar Card", "Income Certificate", "Bank Account Details", "Affidavit of no pucca house"],
        "official_portal": "https://pmaymis.gov.in"
    },
    {
        "name": "National Food Security Scheme (Ration Card)",
        "keywords": ["ration", "rashan", "ration card", "khorak", "food grains", "anaaj", "gehun", "chawal"],
        "department": "Department of Food and Public Distribution",
        "description": "Subsidized food grains (rice, wheat) for Antyodaya and Priority Households.",
        "eligibility_highlights": [
            "Indian citizen resident in the municipal/gram panchayat area",
            "Belonging to BPL / Priority household as per state food portal criteria",
            "Not having income above the state-defined exclusion limit"
        ],
        "documents": ["Family Aadhaar cards", "Electricity/Gas bill for address proof", "Income Certificate", "Passport size photo"],
        "official_portal": "https://nfsa.gov.in"
    },
    {
        "name": "PM Kisan Samman Nidhi",
        "keywords": ["kisan", "farmer", "kheti", "samman nidhi", "6000", "pm kisan"],
        "department": "Ministry of Agriculture & Farmers Welfare",
        "description": "₹6,000 per year income support in three equal four-monthly installments to farmer families.",
        "eligibility_highlights": [
            "Landholding farmer family with cultivable land parcel registered in revenue records",
            "Institutional landholders and high tax-paying individuals are excluded"
        ],
        "documents": ["Aadhaar Card", "Land records (Khatauni/Khasra)", "Bank account linked with Aadhaar"],
        "official_portal": "https://pmkisan.gov.in"
    },
    {
        "name": "Ayushman Bharat (PM-JAY)",
        "keywords": ["ayushman", "health card", "hospital", "ilaj", "treatment", "golden card", "medical"],
        "department": "National Health Authority",
        "description": "Free health insurance coverage up to ₹5 Lakh per family per year for secondary and tertiary hospitalization.",
        "eligibility_highlights": [
            "Families listed in SECC 2011 database or eligible state expansion lists",
            "All senior citizens aged 70+ irrespective of income under recent expansion"
        ],
        "documents": ["Aadhaar Card", "Ration Card", "Mobile number linked to Aadhaar"],
        "official_portal": "https://beneficiary.nha.gov.in"
    }
]

@router.post("/analyze")
def analyze_welfare(request: WelfareInquiryRequest) -> Dict[str, Any]:
    text_lower = request.query.lower()
    matched_scheme = None

    for scheme in SCHEMES_KNOWLEDGE:
        if any(kw in text_lower for kw in scheme["keywords"]):
            matched_scheme = scheme
            break

    if not matched_scheme:
        matched_scheme = SCHEMES_KNOWLEDGE[1] # Default to Ration Card if general query

    return {
        "query": request.query,
        "matched_scheme": matched_scheme["name"],
        "department": matched_scheme["department"],
        "summary": matched_scheme["description"],
        "eligibility_criteria": matched_scheme["eligibility_highlights"],
        "required_documents": matched_scheme["documents"],
        "official_portal": matched_scheme["official_portal"],
        "disclaimer": "This is an informational civic guidance tool. NagarVaani does not guarantee eligibility or process government benefits. Official verification on the government portal is required."
    }
