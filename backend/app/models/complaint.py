import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, Integer, String, Text, Float, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from app.database.session import Base

def generate_reference_id() -> str:
    # Format: NV-YYYYMMDD-XXXX (e.g. NV-20261128-4821)
    date_str = datetime.now(timezone.utc).strftime("%Y%m%d")
    short_uuid = uuid.uuid4().hex[:4].upper()
    return f"NV-{date_str}-{short_uuid}"

class Complaint(Base):
    __tablename__ = "complaints"

    id = Column(Integer, primary_key=True, index=True)
    reference_id = Column(String(32), unique=True, index=True, default=generate_reference_id)
    category = Column(String(64), nullable=False, index=True)
    original_transcript = Column(Text, nullable=False)
    description = Column(Text, nullable=False)
    language = Column(String(32), default="hi-IN")
    
    # Location details
    landmark = Column(String(128), nullable=True)
    city = Column(String(64), nullable=True, default="Prayagraj")
    area = Column(String(128), nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    location_source = Column(String(32), default="manual")
    
    # Administration
    department = Column(String(64), nullable=False)
    priority = Column(String(32), default="medium")
    priority_score = Column(Float, default=40.0)
    status = Column(String(32), default="Received", index=True)
    cluster_id = Column(String(32), nullable=True, index=True)
    submission_type = Column(String(32), default="demo_submission")
    
    # Photo Evidence
    photo_url = Column(String(256), nullable=True)
    photo_category = Column(String(64), nullable=True)
    photo_description = Column(Text, nullable=True)
    photo_mismatch = Column(Integer, default=0)

    # Timestamps
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    # Relationships
    status_history = relationship("ComplaintStatusHistory", back_populates="complaint", cascade="all, delete-orphan", order_by="ComplaintStatusHistory.created_at.desc()")


class ComplaintStatusHistory(Base):
    __tablename__ = "complaint_status_history"

    id = Column(Integer, primary_key=True, index=True)
    complaint_id = Column(Integer, ForeignKey("complaints.id"), nullable=False, index=True)
    previous_status = Column(String(32), nullable=True)
    new_status = Column(String(32), nullable=False)
    actor_id = Column(String(64), default="system")
    note = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    complaint = relationship("Complaint", back_populates="status_history")
