import hashlib
import json
import uuid
import logging
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database.session import get_db
from app.models.complaint import Complaint, ComplaintStatusHistory
from app.models.records import VoiceRecording, Transcript, VoiceSession, EvidenceRecord, ComplaintAIAnalysis, WorkOrder
from app.services.vision_service import vision_service

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Voice & Unified Record Engine"])

AUDIO_DIR = Path("uploads/audio")
AUDIO_DIR.mkdir(parents=True, exist_ok=True)
ALLOWED_AUDIO_EXTS = {".webm", ".wav", ".mp3", ".m4a", ".ogg"}
MAX_AUDIO_BYTES = 15 * 1024 * 1024  # 15 MB


class VoiceSessionCreate(BaseModel):
    language: Optional[str] = "hi-IN"


class FollowUpRequest(BaseModel):
    question: str
    answer: str


@router.post("/voice/transcribe")
async def transcribe_voice(
    file: UploadFile = File(...),
    language: Optional[str] = Form("hi-IN"),
    session_id: Optional[str] = Form(None),
    complaint_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
):
    """
    Upload audio recording, validate file type/size, store VoiceRecording,
    and transcribe via configured Groq Whisper STT provider.
    """
    ext = Path(file.filename or "audio.webm").suffix.lower()
    if ext not in ALLOWED_AUDIO_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported audio format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_AUDIO_EXTS))}",
        )

    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")
    if len(content) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=400, detail="Audio file exceeds 15 MB limit.")

    recording_id = f"REC-{uuid.uuid4().hex[:8].upper()}"
    transcript_id = f"TR-{uuid.uuid4().hex[:8].upper()}"
    saved_name = f"{recording_id}{ext}"
    saved_path = AUDIO_DIR / saved_name
    saved_path.write_bytes(content)

    rec = VoiceRecording(
        recording_id=recording_id,
        complaint_id=complaint_id,
        file_path=f"/uploads/audio/{saved_name}",
        mime_type=file.content_type or "audio/webm",
        duration_seconds=round(max(1.0, len(content) / 16000.0), 1),
        file_size=len(content),
        language=language or "hi-IN",
    )
    db.add(rec)
    db.commit()

    transcript_text = ""
    provider = "browser_fallback_required"
    model_used = None
    status = "requires_manual_or_browser_stt"

    if settings.GROQ_API_KEY and settings.GROQ_API_KEY.strip():
        try:
            from groq import Groq
            client = Groq(api_key=settings.GROQ_API_KEY.strip())
            lang_hint = "hi" if (language or "").startswith("hi") else "en"
            with open(saved_path, "rb") as audio_fh:
                stt_resp = client.audio.transcriptions.create(
                    file=(saved_name, audio_fh.read()),
                    model="whisper-large-v3-turbo",
                    language=lang_hint,
                    response_format="json",
                    timeout=15.0,
                )
            transcript_text = getattr(stt_resp, "text", "") or ""
            provider = "groq_whisper"
            model_used = "whisper-large-v3-turbo"
            status = "completed"
        except Exception as e:
            logger.warning(f"Groq Whisper STT failed: {e}")
            status = "stt_unavailable"

    tr = Transcript(
        transcript_id=transcript_id,
        recording_id=recording_id,
        transcript_text=transcript_text,
        provider=provider,
        model=model_used,
        confidence=None,
    )
    db.add(tr)

    if session_id:
        sess = db.query(VoiceSession).filter(VoiceSession.session_id == session_id).first()
        if sess:
            history = json.loads(sess.transcript_history_json or "[]")
            history.append({"recording_id": recording_id, "transcript_id": transcript_id, "text": transcript_text})
            sess.transcript_history_json = json.dumps(history)

    db.commit()

    return {
        "recording_id": recording_id,
        "transcript_id": transcript_id,
        "language": language or "hi-IN",
        "transcript": transcript_text,
        "provider": provider,
        "model": model_used,
        "file_url": rec.file_path,
        "status": status,
    }


@router.post("/voice/sessions")
def create_voice_session(payload: VoiceSessionCreate, db: Session = Depends(get_db)):
    session_id = f"VS-{uuid.uuid4().hex[:8].upper()}"
    sess = VoiceSession(session_id=session_id, language=payload.language or "hi-IN")
    db.add(sess)
    db.commit()
    db.refresh(sess)
    return {
        "session_id": sess.session_id,
        "language": sess.language,
        "status": sess.status,
        "created_at": sess.created_at,
    }


@router.get("/voice/sessions/{session_id}")
def get_voice_session(session_id: str, db: Session = Depends(get_db)):
    sess = db.query(VoiceSession).filter(VoiceSession.session_id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Voice session not found")
    return {
        "session_id": sess.session_id,
        "language": sess.language,
        "status": sess.status,
        "transcript_history": json.loads(sess.transcript_history_json or "[]"),
        "follow_up_answers": json.loads(sess.follow_up_answers_json or "[]"),
        "created_at": sess.created_at,
    }


@router.post("/voice/sessions/{session_id}/follow-up")
def add_voice_follow_up(session_id: str, payload: FollowUpRequest, db: Session = Depends(get_db)):
    sess = db.query(VoiceSession).filter(VoiceSession.session_id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Voice session not found")
    answers = json.loads(sess.follow_up_answers_json or "[]")
    answers.append({"question": payload.question, "answer": payload.answer})
    sess.follow_up_answers_json = json.dumps(answers)
    db.commit()
    return {"session_id": session_id, "follow_up_answers": answers}


@router.post("/records/{id_or_ref}/evidence")
async def upload_complaint_evidence(
    id_or_ref: str,
    file: UploadFile = File(...),
    evidence_stage: str = Form("after_work"),
    uploaded_by: str = Form("field_worker"),
    note: Optional[str] = Form(None),
    db: Session = Depends(get_db),
):
    """
    Attach staged evidence (initial_report, during_work, after_work, citizen_verification)
    to a unified civic complaint record with SHA-256 hash and audit trail.
    """
    complaint = None
    if id_or_ref.isdigit():
        complaint = db.query(Complaint).filter(Complaint.id == int(id_or_ref)).first()
    if not complaint:
        complaint = db.query(Complaint).filter(Complaint.reference_id == id_or_ref.strip().upper()).first()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")

    content = await file.read()
    is_valid, err_msg = vision_service.validate_file(file.filename, content, file.content_type)
    if not is_valid:
        raise HTTPException(status_code=400, detail=err_msg)

    rel_url, _ = vision_service.save_image(file.filename, content)
    analysis = vision_service.analyze_image(content, file.filename, complaint.category)
    file_hash = hashlib.sha256(content).hexdigest()

    ev = EvidenceRecord(
        complaint_id=complaint.id,
        evidence_type="photo",
        file_path=rel_url,
        file_hash=file_hash,
        evidence_stage=evidence_stage,
        analysis_json=json.dumps(analysis),
        uploaded_by=uploaded_by,
    )
    db.add(ev)

    # Audit trail & status transition if after_work
    if evidence_stage == "after_work":
        old_status = complaint.status
        complaint.status = "Awaiting Verification"
        db.add(
            ComplaintStatusHistory(
                complaint_id=complaint.id,
                previous_status=old_status,
                new_status="Awaiting Verification",
                actor_id=uploaded_by,
                note=note or f"After-work resolution photo uploaded ({rel_url})",
            )
        )
        wo = db.query(WorkOrder).filter(WorkOrder.complaint_id == complaint.id).first()
        if wo:
            wo.status = "awaiting_verification"
            wo.after_photo_url = rel_url
            if note:
                wo.completion_note = note

    db.commit()
    return {
        "reference_id": complaint.reference_id,
        "evidence_stage": evidence_stage,
        "file_url": rel_url,
        "file_hash": file_hash,
        "analysis": analysis,
        "complaint_status": complaint.status,
    }


@router.get("/records/{id_or_ref}/full")
def get_full_civic_record(id_or_ref: str, db: Session = Depends(get_db)):
    """Return the complete unified civic record with recordings, transcripts, evidence, AI analyses, work orders, and audit history."""
    complaint = None
    if id_or_ref.isdigit():
        complaint = db.query(Complaint).filter(Complaint.id == int(id_or_ref)).first()
    if not complaint:
        complaint = db.query(Complaint).filter(Complaint.reference_id == id_or_ref.strip().upper()).first()
    if not complaint:
        raise HTTPException(status_code=404, detail="Complaint not found")

    recordings = db.query(VoiceRecording).filter(VoiceRecording.complaint_id == complaint.id).all()
    rec_ids = [r.recording_id for r in recordings]
    transcripts = db.query(Transcript).filter(Transcript.recording_id.in_(rec_ids)).all() if rec_ids else []
    evidence = db.query(EvidenceRecord).filter(EvidenceRecord.complaint_id == complaint.id).all()
    ai_logs = db.query(ComplaintAIAnalysis).filter(ComplaintAIAnalysis.complaint_id == complaint.id).all()
    work_orders = db.query(WorkOrder).filter(WorkOrder.complaint_id == complaint.id).all()

    return {
        "complaint": {
            "id": complaint.id,
            "reference_id": complaint.reference_id,
            "category": complaint.category,
            "description": complaint.description,
            "original_transcript": complaint.original_transcript,
            "language": complaint.language,
            "landmark": complaint.landmark,
            "area": complaint.area,
            "city": complaint.city,
            "latitude": complaint.latitude,
            "longitude": complaint.longitude,
            "location_source": complaint.location_source,
            "department": complaint.department,
            "priority": complaint.priority,
            "priority_score": complaint.priority_score,
            "status": complaint.status,
            "cluster_id": complaint.cluster_id,
            "photo_url": complaint.photo_url,
            "created_at": complaint.created_at,
        },
        "voice_recordings": [
            {"recording_id": r.recording_id, "file_path": r.file_path, "duration_seconds": r.duration_seconds, "language": r.language}
            for r in recordings
        ],
        "transcripts": [
            {"transcript_id": t.transcript_id, "text": t.transcript_text, "provider": t.provider, "model": t.model}
            for t in transcripts
        ],
        "evidence": [
            {
                "id": e.id,
                "file_path": e.file_path,
                "file_hash": e.file_hash,
                "evidence_stage": e.evidence_stage,
                "uploaded_by": e.uploaded_by,
                "analysis": json.loads(e.analysis_json) if e.analysis_json else None,
                "created_at": e.created_at,
            }
            for e in evidence
        ],
        "ai_analyses": [
            {"analysis_type": a.analysis_type, "provider": a.provider, "model": a.model, "result": json.loads(a.result_json)}
            for a in ai_logs
        ],
        "work_orders": [
            {"work_order_id": w.work_order_id, "worker_id": w.worker_id, "status": w.status, "sequence": w.sequence, "estimated_arrival": w.estimated_arrival}
            for w in work_orders
        ],
        "audit_history": [
            {"previous_status": h.previous_status, "new_status": h.new_status, "actor_id": h.actor_id, "note": h.note, "created_at": h.created_at}
            for h in complaint.status_history
        ],
    }
