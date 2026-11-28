from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.database.session import get_db
from app.core.config import settings

router = APIRouter(prefix="/health", tags=["Health"])

@router.get("")
def check_health(db: Session = Depends(get_db)):
    # Verify DB connectivity
    db_ok = False
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False

    return {
        "status": "healthy" if db_ok else "degraded",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "database": "connected" if db_ok else "disconnected",
        "groq_configured": bool(settings.GROQ_API_KEY.strip()),
        "groq_model": settings.GROQ_MODEL if settings.GROQ_API_KEY.strip() else None,
        "gemini_vision_configured": bool(settings.GEMINI_API_KEY.strip()),
        "gemini_vision_model": settings.GEMINI_VISION_MODEL if settings.GEMINI_API_KEY.strip() else None,
        "timestamp": datetime.now(timezone.utc).isoformat()
    }
