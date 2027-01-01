import logging

from aiokafka.admin import AIOKafkaAdminClient
from fastapi import APIRouter, Depends, Response, status
from redis.asyncio import Redis
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.session import get_db

router = APIRouter(tags=["health"])
logger = logging.getLogger("resolveiq.health")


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
        logger.exception("Database readiness check failed")
        checks["database"] = "unreachable"
        ok = False

    redis_client = Redis.from_url(settings.redis_url, socket_connect_timeout=1.5, socket_timeout=1.5)
    try:
        pong = await redis_client.ping()
        checks["redis"] = "ok" if pong else "error"
        if not pong:
            ok = False
    except Exception:
        logger.exception("Redis readiness check failed")
        checks["redis"] = "unreachable"
        ok = False
    finally:
        await redis_client.aclose()

    kafka_client = AIOKafkaAdminClient(
        bootstrap_servers=settings.kafka_bootstrap_servers,
        request_timeout_ms=1500,
    )
    try:
        await kafka_client.start()
        checks["kafka"] = "ok"
    except Exception:
        logger.exception("Kafka readiness check failed")
        checks["kafka"] = "unreachable"
        ok = False
    finally:
        await kafka_client.close()

    if not ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return {"status": "ready" if ok else "not_ready", "checks": checks}