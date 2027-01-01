import uuid
from collections.abc import AsyncGenerator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings

database_url = settings.database_url
if database_url.startswith("postgresql://"):
    database_url = database_url.replace("postgresql://", "postgresql+asyncpg://", 1)

engine = create_async_engine(database_url, future=True)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session


async def apply_tenant_context(
    session: AsyncSession,
    organization_id: uuid.UUID | None,
    *,
    is_platform_admin: bool = False,
) -> None:
    org_val = str(organization_id) if organization_id else ""
    admin_val = "true" if is_platform_admin else "false"
    await session.execute(
        text(
            "SELECT set_config('app.current_org_id', :org_id, true), "
            "set_config('app.is_platform_admin', :is_admin, true)"
        ),
        {"org_id": org_val, "is_admin": admin_val},
    )