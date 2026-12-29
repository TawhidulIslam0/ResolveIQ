import uuid
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession


async def apply_tenant_context(
    session: AsyncSession,
    organization_id: uuid.UUID | None,
    *,
    is_platform_admin: bool = False,
) -> None:
    org_val = str(organization_id) if organization_id else ""
    admin_val = "true" if is_platform_admin else "false"
    await session.execute(
        text("SELECT set_config('app.current_org_id', :org_id, true), set_config('app.is_platform_admin', :is_admin, true)"),
        {"org_id": org_val, "is_admin": admin_val},
    )