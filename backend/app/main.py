import logging
from pathlib import Path
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.database.session import engine, Base, ensure_sqlite_columns
from app.models import complaint as _complaint_models  # noqa: F401
from app.models import records as _record_models  # noqa: F401
from app.routes import health, complaints, welfare, community_pulse, voice, routing, digital_twin

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("nagarvaani")

# Ensure uploads directory exists
uploads_dir = Path("uploads")
uploads_dir.mkdir(parents=True, exist_ok=True)

# Initialize database tables & migrate any new columns safely
Base.metadata.create_all(bind=engine)
ensure_sqlite_columns()

@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Database verified on startup.")
    yield
    logger.info("Application shutdown.")

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="NagarVaani Voice-First Civic Assistance Platform API",
    lifespan=lifespan
)

# Serve uploaded evidence photographs
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(health.router, prefix=settings.API_PREFIX)
app.include_router(complaints.router, prefix=settings.API_PREFIX)
app.include_router(welfare.router, prefix=settings.API_PREFIX)
app.include_router(community_pulse.router, prefix=settings.API_PREFIX)
app.include_router(voice.router, prefix=settings.API_PREFIX)
app.include_router(routing.router, prefix=settings.API_PREFIX)
app.include_router(digital_twin.router, prefix=settings.API_PREFIX)

@app.get("/")
def root():
    return {
        "message": "Welcome to NagarVaani Civic Voice API",
        "tagline": "Your Voice. Your Neighbourhood. Your City.",
        "docs": "/docs",
        "api_health": f"{settings.API_PREFIX}/health"
    }
