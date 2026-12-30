from contextlib import asynccontextmanager
import time
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.core.config import get_settings
from app.database.session import Base, engine
from app.database.migrate import run_migrations
import app.models  # noqa: F401 - register ORM models
from app.routes import auth, citizen, officer, optimization, common, locations, documents, chatbot, verification, medical

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    run_migrations()
    yield


app = FastAPI(
    title="NYAYASETU API",
    description="Equity-First Welfare Subsidy Allocator — NAYANA AI & Quantum-Assisted Optimization Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(locations.router)
app.include_router(documents.router)
app.include_router(chatbot.router)
app.include_router(verification.router)
app.include_router(medical.router)
app.include_router(citizen.router)
app.include_router(officer.router)
app.include_router(optimization.router)
app.include_router(common.router)


@app.get("/health", tags=["System"])
def root_health_check():
    return {
        "status": "ok",
        "service": "NYAYASETU API",
        "version": "1.0.0",
        "backend_connected": True,
    }


@app.get("/api/health", tags=["System"])
def health_check():
    return {
        "status": "healthy",
        "service": "NYAYASETU API",
        "version": "1.0.0",
        "quantum_mode": settings.QUANTUM_BACKEND_MODE,
        "db_dialect": engine.dialect.name,
    }


@app.get("/api/connection-test", tags=["System"])
def connection_test():
    """Actively test backend and database connectivity via SQLAlchemy."""
    t0 = time.perf_counter()
    db_connected = False
    db_error = None
    tables_checked: dict[str, int] = {}
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            db_connected = True
            for tbl in ("families", "applications", "welfare_schemes"):
                try:
                    cnt = conn.execute(text(f"SELECT COUNT(*) FROM {tbl}")).scalar()
                    tables_checked[tbl] = int(cnt or 0)
                except Exception:
                    pass
    except Exception as exc:
        db_error = str(exc)

    latency_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    return {
        "backend_connected": True,
        "database_connected": db_connected,
        "db_dialect": engine.dialect.name,
        "db_latency_ms": latency_ms,
        "tables_checked": tables_checked,
        "supabase_configured": False,
        "cors_origins": settings.cors_origin_list,
        "error": db_error,
    }
