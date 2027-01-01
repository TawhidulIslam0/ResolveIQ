import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.api.health import router as health_router
from app.api.v1.auth import router as auth_router
from app.api.v1.incidents import router as incidents_router
from app.core.config import settings
from app.core.logging_context import (
    CorrelationMiddleware,
    configure_logging,
    install_exception_handlers,
)
from app.db.session import engine
from app.models import auth as _auth_models  # noqa: F401
from app.models import incident as _incident_models  # noqa: F401
from app.services.outbox import run_outbox_publisher

configure_logging("DEBUG" if settings.app_env == "development" else "INFO")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Schema changes are applied via Alembic (alembic upgrade head), not create_all.
    stop_publisher = asyncio.Event()
    publisher_task = asyncio.create_task(run_outbox_publisher(stop_publisher))
    try:
        yield
    finally:
        stop_publisher.set()
        publisher_task.cancel()
        try:
            await publisher_task
        except asyncio.CancelledError:
            pass
        await engine.dispose()


app = FastAPI(
    title=settings.app_name,
    version="0.2.0",
    description="AI-assisted incident management API",
    lifespan=lifespan,
)

app.add_middleware(CorrelationMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[x.strip() for x in settings.cors_origins.split(",") if x.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

install_exception_handlers(app)
app.include_router(health_router)
app.include_router(auth_router, prefix="/api/v1")
app.include_router(incidents_router, prefix="/api/v1")


@app.get("/health")
async def health():
    async with engine.connect() as conn:
        await conn.execute(text("SELECT 1"))
    return {"status": "healthy", "service": "resolveiq-api"}


@app.get("/")
async def root():
    return {"name": settings.app_name, "docs": "/docs", "api": "/api/v1"}