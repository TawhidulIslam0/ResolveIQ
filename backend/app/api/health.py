from fastapi import APIRouter, Depends, Response, status
from redis.asyncio import Redis
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.session import get_db

router = APIRouter(tags=["health"])


@router.get("/healthz")
async def healthz() -> dict[str, str]:
    return {"status": "ok", "service": "resolveiq-api"}


@router.get("/readyz")
async def readyz(response: Response, db: AsyncSession = Depends(get_db)) -> dict:
    checks: dict[str, str] = {}
    ok = True

    try:
        await db.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception:
        checks["database"] = "unreachable"
        ok = False

    redis_client = Redis.from_url(settings.redis_url, socket_connect_timeout=1.5, socket_timeout=1.5)
    try:
        pong = await redis_client.ping()
        checks["redis"] = "ok" if pong else "error"
        if not pong:
            ok = False
    except Exception:
        checks["redis"] = "unreachable"
        ok = False
    finally:
        await redis_client.aclose()

    if not ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return {"status": "ready" if ok else "not_ready", "checks": checks}