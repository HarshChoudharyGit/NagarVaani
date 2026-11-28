from typing import Optional, List
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict

class ComplaintAnalyzeRequest(BaseModel):
    transcript: str = Field(..., min_length=2, description="Transcribed civic voice complaint text")
    language: Optional[str] = Field("hi-IN", description="Language code e.g. hi-IN or en-IN")

class ComplaintAnalyzeResponse(BaseModel):
    category: str = Field(..., description="Detected category e.g. Streetlight, Garbage, Road damage")
    description: str = Field(..., description="Clear summary description of the issue")
    landmark: Optional[str] = Field(None, description="Extracted landmark if mentioned")
    area: Optional[str] = Field(None, description="Extracted area or locality")
    city: Optional[str] = Field(None, description="Extracted city")
    duration: Optional[str] = Field(None, description="Extracted duration e.g. 3 days")
    priority: str = Field("medium", description="Urgency/priority: low, medium, high, urgent")
    department: str = Field(..., description="Responsible municipal department")
    language: str = Field("hi-IN", description="Detected language")
    missing_fields: List[str] = Field(default_factory=list, description="Fields required for submission that are missing")
    follow_up_question: Optional[str] = Field(None, description="Polite question asking for missing field in user's language")
    processing_mode: str = Field("fallback", description="'groq_llm' or 'deterministic_fallback'")

class ComplaintCreate(BaseModel):
    category: str
    original_transcript: str
    description: str
    language: Optional[str] = "hi-IN"
    landmark: Optional[str] = None
    city: Optional[str] = "Prayagraj"
    area: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    department: str
    priority: Optional[str] = "medium"
    photo_url: Optional[str] = None
    photo_category: Optional[str] = None
    photo_description: Optional[str] = None
    photo_mismatch: Optional[bool] = False

class PhotoUploadResponse(BaseModel):
    photo_url: str
    detected_category: str
    description: str
    confidence: float
    category_match: bool
    mismatch_warning: Optional[str]
    suggested_category: str
    method: str

class StatusHistoryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    previous_status: Optional[str]
    new_status: str
    note: Optional[str]
    created_at: datetime

class ComplaintResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    reference_id: str
    category: str
    original_transcript: str
    description: str
    language: str
    landmark: Optional[str]
    city: Optional[str]
    area: Optional[str]
    latitude: Optional[float]
    longitude: Optional[float]
    department: str
    priority: str
    status: str
    submission_type: str
    photo_url: Optional[str] = None
    photo_category: Optional[str] = None
    photo_description: Optional[str] = None
    photo_mismatch: Optional[bool] = False
    created_at: datetime
    updated_at: datetime

class ComplaintDetailResponse(ComplaintResponse):
    status_history: List[StatusHistoryResponse] = []

class StatusUpdateRequest(BaseModel):
    status: str = Field(..., description="Target status: Received, Under Review, In Progress, Resolved, Rejected")
    note: Optional[str] = Field(None, description="Reason or note for status transition")
