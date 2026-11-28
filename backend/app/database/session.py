from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker
from app.core.config import settings

# SQLite configuration: check_same_thread=False allows multiple threads in FastAPI
connect_args = {"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(
    settings.DATABASE_URL,
    connect_args=connect_args,
    echo=False
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def ensure_sqlite_columns():
    """Safely add newly introduced columns to existing SQLite tables without losing data."""
    if not settings.DATABASE_URL.startswith("sqlite"):
        return
    migrations = [
        ("complaints", "location_source", "VARCHAR(32) DEFAULT 'manual'"),
        ("complaints", "priority_score", "FLOAT DEFAULT 40.0"),
        ("complaints", "cluster_id", "VARCHAR(32)"),
        ("complaint_status_history", "actor_id", "VARCHAR(64) DEFAULT 'system'"),
    ]
    with engine.connect() as conn:
        for table, col, col_def in migrations:
            try:
                cols = [row[1] for row in conn.execute(text(f"PRAGMA table_info({table})")).fetchall()]
                if cols and col not in cols:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {col_def}"))
                    conn.commit()
            except Exception:
                pass

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
