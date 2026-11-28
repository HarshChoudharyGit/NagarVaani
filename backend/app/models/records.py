from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Text, Float, DateTime, ForeignKey, Boolean
from app.database.session import Base


class VoiceRecording(Base):
    __tablename__ = "voice_recordings"

    id = Column(Integer, primary_key=True, index=True)
    recording_id = Column(String(32), unique=True, index=True, nullable=False)
    complaint_id = Column(Integer, ForeignKey("complaints.id"), nullable=True, index=True)
    file_path = Column(String(256), nullable=False)
    mime_type = Column(String(64), nullable=False)
    duration_seconds = Column(Float, default=0.0)
    file_size = Column(Integer, default=0)
    language = Column(String(32), default="hi-IN")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class Transcript(Base):
    __tablename__ = "transcripts"

    id = Column(Integer, primary_key=True, index=True)
    transcript_id = Column(String(32), unique=True, index=True, nullable=False)
    recording_id = Column(String(32), ForeignKey("voice_recordings.recording_id"), nullable=True, index=True)
    transcript_text = Column(Text, nullable=False)
    provider = Column(String(64), default="groq_whisper")
    model = Column(String(64), default="whisper-large-v3-turbo")
    confidence = Column(Float, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class VoiceSession(Base):
    __tablename__ = "voice_sessions"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(String(32), unique=True, index=True, nullable=False)
    language = Column(String(32), default="hi-IN")
    transcript_history_json = Column(Text, default="[]")
    follow_up_answers_json = Column(Text, default="[]")
    status = Column(String(32), default="active")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class EvidenceRecord(Base):
    __tablename__ = "evidence"

    id = Column(Integer, primary_key=True, index=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id"), nullable=False, index=True)
    evidence_type = Column(String(32), default="photo")
    file_path = Column(String(256), nullable=False)
    file_hash = Column(String(64), nullable=False)
    evidence_stage = Column(String(32), default="initial_report")  # initial_report, during_work, after_work, citizen_verification
    analysis_json = Column(Text, nullable=True)
    uploaded_by = Column(String(64), default="citizen")
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class ComplaintAIAnalysis(Base):
    __tablename__ = "complaint_ai_analysis"

    id = Column(Integer, primary_key=True, index=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id"), nullable=False, index=True)
    analysis_type = Column(String(64), nullable=False)
    provider = Column(String(64), nullable=False)
    model = Column(String(64), nullable=True)
    result_json = Column(Text, nullable=False)
    confidence = Column(Float, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class FieldWorker(Base):
    __tablename__ = "workers"

    id = Column(Integer, primary_key=True, index=True)
    worker_id = Column(String(32), unique=True, index=True, nullable=False)
    name = Column(String(128), nullable=False)
    department = Column(String(64), nullable=False, index=True)
    skills = Column(String(256), default="")
    start_lat = Column(Float, default=25.4484)
    start_lng = Column(Float, default=81.8340)
    simulated_lat = Column(Float, default=25.4484)
    simulated_lng = Column(Float, default=81.8340)
    is_available = Column(Boolean, default=True)
    max_shift_minutes = Column(Integer, default=480)
    travel_mode = Column(String(32), default="driving")


class RouteOptimization(Base):
    __tablename__ = "route_optimizations"

    id = Column(Integer, primary_key=True, index=True)
    optimization_id = Column(String(32), unique=True, index=True, nullable=False)
    department = Column(String(64), nullable=False)
    objective = Column(String(64), default="priority_and_distance")
    travel_mode = Column(String(32), default="driving")
    status = Column(String(32), default="proposed")  # proposed, approved
    optimization_method = Column(String(64), default="OR-Tools")
    routes_json = Column(Text, nullable=False)
    total_distance_km = Column(Float, default=0.0)
    total_duration_minutes = Column(Integer, default=0)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    approved_at = Column(DateTime, nullable=True)


class WorkOrder(Base):
    __tablename__ = "work_orders"

    id = Column(Integer, primary_key=True, index=True)
    work_order_id = Column(String(32), unique=True, index=True, nullable=False)
    complaint_id = Column(Integer, ForeignKey("complaints.id"), nullable=False, index=True)
    optimization_id = Column(String(32), ForeignKey("route_optimizations.optimization_id"), nullable=True)
    worker_id = Column(String(32), ForeignKey("workers.worker_id"), nullable=False, index=True)
    sequence = Column(Integer, default=1)
    status = Column(String(32), default="assigned")  # pending, assigned, in_progress, awaiting_verification, resolved
    estimated_arrival = Column(String(16), nullable=True)
    completion_note = Column(Text, nullable=True)
    after_photo_url = Column(String(256), nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
