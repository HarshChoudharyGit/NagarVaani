import re
from typing import Dict, Any, List, Optional

DEPARTMENT_ROUTING_CONFIG = {
    "Streetlight": {
        "department": "Electrical & Public Lighting Department",
        "sub_division": "Sub-Station Lighting Maintenance Wing",
        "routing_reason": "Malfunctioning street lamps, dark corridors, and electrical utility poles.",
        "standard_sla_hours": 24,
        "contact_officer": "Executive Engineer (Lighting)",
    },
    "Garbage Collection": {
        "department": "Solid Waste Management Department",
        "sub_division": "Sanitation & Bio-Waste Rapid Response Unit",
        "routing_reason": "Overflowing public waste containers, illegal dumping, and uncollected household refuse.",
        "standard_sla_hours": 12,
        "contact_officer": "Zonal Sanitation Officer",
    },
    "Road Damage & Potholes": {
        "department": "Public Works Department (PWD)",
        "sub_division": "Urban Road Repair & Hot-Mix Patching Cell",
        "routing_reason": "Asphalt cratering, potholes, structural road breaches, and broken dividers.",
        "standard_sla_hours": 48,
        "contact_officer": "Assistant Engineer (Roads)",
    },
    "Water Leakage & Supply": {
        "department": "Jal Sansthan / Water Works",
        "sub_division": "Water Pipeline & Pressure Maintenance Wing",
        "routing_reason": "Clean drinking water main line bursts, leaking connections, and contaminated supply lines.",
        "standard_sla_hours": 12,
        "contact_officer": "Water Supply Superintendent",
    },
    "Drainage & Sewerage": {
        "department": "Drainage & Sewerage Board",
        "sub_division": "Sewer Jetting & Anti-Waterlogging Unit",
        "routing_reason": "Blocked subterranean conduits, manhole overflow, and open drain backflows.",
        "standard_sla_hours": 24,
        "contact_officer": "Drainage Engineer",
    },
    "Public Sanitation & Hygiene": {
        "department": "Health & Sanitation Department",
        "sub_division": "Public Hygiene & Vector-Control Cell",
        "routing_reason": "Vector control fogging, open defecation, and public toilet sanitization.",
        "standard_sla_hours": 24,
        "contact_officer": "Municipal Health Officer",
    },
    "Other Civic Issue": {
        "department": "Municipal Administration",
        "sub_division": "Central Citizen Grievance Redressal Cell",
        "routing_reason": "General civic inquiry or multi-departmental infrastructure coordination.",
        "standard_sla_hours": 72,
        "contact_officer": "Grievance Officer",
    }
}

class PriorityRoutingService:
    def calculate_priority(
        self,
        category: str,
        transcript: str,
        duration: Optional[str] = None,
        corroborating_reports: int = 1,
        has_photo_evidence: bool = False
    ) -> Dict[str, Any]:
        """
        Deterministic, transparent priority scoring engine.
        Evaluates safety risk, duration, category hazard, and community impact.
        """
        score = 20  # Base civic grievance baseline
        factors: List[str] = []
        text_lower = (transcript or "").lower()

        # 1. Category-specific hazard weighting
        cat_lower = (category or "").lower()
        if "drainage" in cat_lower or "sewer" in cat_lower:
            score += 25
            factors.append("Biohazard & stagnant water contamination risk (+25)")
        elif "road" in cat_lower or "pothole" in cat_lower:
            score += 25
            factors.append("Vehicular accident hazard for two-wheelers and pedestrians (+25)")
        elif "water" in cat_lower and ("leak" in cat_lower or "pipe" in cat_lower):
            score += 20
            factors.append("Continuous potable water resource loss (+20)")
        elif "garbage" in cat_lower:
            score += 15
            factors.append("Public health vector breeding vector (+15)")
        elif "streetlight" in cat_lower:
            score += 15
            factors.append("Night visibility and pedestrian safety concern (+15)")

        # 2. Safety-critical keywords (Deterministic escalation)
        safety_keywords = [
            "accident", "danger", "khatra", "emergency", "school", 
            "hospital", "bachhe", "children", "fall", "gir gaya", "deep", "gehra"
        ]
        matched_safety = [kw for kw in safety_keywords if kw in text_lower]
        if matched_safety:
            score += 25
            factors.append(f"Immediate safety-critical keywords detected: '{', '.join(matched_safety)}' (+25)")

        # 3. Issue duration factor
        if duration:
            dur_lower = duration.lower()
            if any(w in dur_lower for w in ["hafte", "week", "mahine", "month", "7", "10", "15"]):
                score += 20
                factors.append(f"Prolonged unresolved duration ({duration}) (+20)")
            elif any(w in dur_lower for w in ["3", "teen", "4", "chaar", "5", "paanch"]):
                score += 10
                factors.append(f"Chronic duration over 3 days ({duration}) (+10)")

        # 4. Community corroboration factor (Cluster duplicates)
        if corroborating_reports >= 5:
            score += 25
            factors.append(f"High community impact: {corroborating_reports} citizen complaints clustered (+25)")
        elif corroborating_reports >= 2:
            score += 15
            factors.append(f"Corroborated by {corroborating_reports} independent citizen reports (+15)")

        # 5. Verified photo evidence attached
        if has_photo_evidence:
            score += 5
            factors.append("Verified visual photo evidence corroborates complaint (+5)")

        final_score = max(10, min(100, score))

        if final_score >= 75:
            priority_level = "urgent"
        elif final_score >= 50:
            priority_level = "high"
        elif final_score >= 30:
            priority_level = "medium"
        else:
            priority_level = "low"

        explanation = (
            f"Assigned priority '{priority_level.upper()}' (Score: {final_score}/100) based on "
            f"{len(factors)} transparent municipal evaluation criteria."
        )

        return {
            "priority_level": priority_level,
            "score": final_score,
            "explanation": explanation,
            "factors": factors
        }

    def get_department_routing(self, category: str) -> Dict[str, Any]:
        """
        Configurable municipal department routing with simulated dispatch metadata.
        """
        match = DEPARTMENT_ROUTING_CONFIG.get(category, DEPARTMENT_ROUTING_CONFIG["Other Civic Issue"])
        return {
            "category": category,
            "recommended_department": match["department"],
            "sub_division": match["sub_division"],
            "routing_reason": match["routing_reason"],
            "standard_sla_hours": match["standard_sla_hours"],
            "contact_officer": match["contact_officer"],
            "is_simulated": True,
            "simulation_notice": "Department assignment is simulated for prototype evaluation until municipal ERP integration is active."
        }

priority_routing_service = PriorityRoutingService()

