from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.models.complaint import Complaint, ComplaintStatusHistory, generate_reference_id
from app.schemas.complaint import (
    ComplaintAnalyzeRequest,
    ComplaintAnalyzeResponse,
    ComplaintCreate,
    ComplaintResponse,
    ComplaintDetailResponse,
    StatusUpdateRequest
)
from app.services.ai_service import ai_service

router = APIRouter(prefix="/complaints", tags=["Complaints"])

@router.post("/analyze", response_model=ComplaintAnalyzeResponse)
def analyze_complaint(request: ComplaintAnalyzeRequest):
    """
    Extract category, landmark, area, duration, priority and missing fields from voice transcript.
    Uses Groq LLM if configured; otherwise seamlessly uses deterministic fallback parser.
    """
    result = ai_service.analyze_complaint(request.transcript, request.language or "hi-IN")
    return ComplaintAnalyzeResponse(**result)

@router.post("", response_model=ComplaintResponse, status_code=201)
def create_complaint(data: ComplaintCreate, db: Session = Depends(get_db)):
    """
    Create a new civic complaint with a generated reference ID.
    Explicitly marked as demo_submission as required by specification.
    """
    ref_id = generate_reference_id()
    new_complaint = Complaint(
        reference_id=ref_id,
        category=data.category,
        original_transcript=data.original_transcript,
        description=data.description,
        language=data.language or "hi-IN",
        landmark=data.landmark,
        city=data.city or "Prayagraj",
        area=data.area,
        latitude=data.latitude,
        longitude=data.longitude,
        department=data.department,
        priority=data.priority or "medium",
        status="Received",
        submission_type="demo_submission"
    )
    db.add(new_complaint)
    db.commit()
    db.refresh(new_complaint)

    # Initial status entry
    initial_history = ComplaintStatusHistory(
        complaint_id=new_complaint.id,
        previous_status=None,
        new_status="Received",
        note="Civic complaint registered via NagarVaani Voice Assistant (Simulated Demo)"
    )
    db.add(initial_history)
    db.commit()

    return new_complaint

@router.get("", response_model=List[ComplaintResponse])
def list_complaints(
    category: str = Query(None, description="Filter by category"),
    status: str = Query(None, description="Filter by status"),
    search: str = Query(None, description="Search reference ID, landmark, or description"),
    db: Session = Depends(get_db)
):
    """
    List registered civic complaints, ordered by newest first.
    """
    query = db.query(Complaint)
    if category:
        query = query.filter(Complaint.category == category)
    if status:
        query = query.filter(Complaint.status == status)
    if search:
        search_term = f"%{search}%"
        query = query.filter(
            (Complaint.reference_id.ilike(search_term)) |
            (Complaint.landmark.ilike(search_term)) |
            (Complaint.description.ilike(search_term)) |
            (Complaint.area.ilike(search_term))
        )
    return query.order_by(Complaint.created_at.desc()).all()

@router.get("/{id_or_ref}", response_model=ComplaintDetailResponse)
def get_complaint(id_or_ref: str, db: Session = Depends(get_db)):
    """
    Get full complaint details including status history by numeric ID or Reference ID.
    """
    complaint = None
    if id_or_ref.isdigit():
        complaint = db.query(Complaint).filter(Complaint.id == int(id_or_ref)).first()
    if not complaint:
        complaint = db.query(Complaint).filter(Complaint.reference_id == id_or_ref.strip().upper()).first()
    
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")
    
    return complaint

@router.patch("/{id_or_ref}/status", response_model=ComplaintDetailResponse)
def update_complaint_status(id_or_ref: str, update: StatusUpdateRequest, db: Session = Depends(get_db)):
    """
    Update complaint status for demo/simulation tracking.
    """
    complaint = None
    if id_or_ref.isdigit():
        complaint = db.query(Complaint).filter(Complaint.id == int(id_or_ref)).first()
    if not complaint:
        complaint = db.query(Complaint).filter(Complaint.reference_id == id_or_ref.strip().upper()).first()

    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")

    old_status = complaint.status
    complaint.status = update.status
    
    history_entry = ComplaintStatusHistory(
        complaint_id=complaint.id,
        previous_status=old_status,
        new_status=update.status,
        note=update.note or f"Status changed from {old_status} to {update.status} (Simulated Demo Action)"
    )
    db.add(history_entry)
    db.commit()
    db.refresh(complaint)

    return complaint
