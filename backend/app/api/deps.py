from __future__ import annotations

import uuid
from dataclasses import dataclass

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models.auth import OrgRole, Organization, OrganizationMembership, User

bearer_scheme = HTTPBearer(auto_error=False)

ROLE_RANK: dict[OrgRole, int] = {
    OrgRole.VIEWER: 1,
    OrgRole.RESPONDER: 2,
    OrgRole.INCIDENT_MANAGER: 3,
    OrgRole.ADMIN: 4,
    OrgRole.OWNER: 5,
}


@dataclass(frozen=True)
class AuthContext:
    user_id: uuid.UUID
    organization_id: uuid.UUID
    role: OrgRole
    token_version: int
    is_platform_admin: bool = False


async def get_auth_context(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> AuthContext:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        payload = decode_access_token(
            credentials.credentials,
            secret_key=settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Access token expired",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate access token",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    try:
        user_id = uuid.UUID(str(payload["sub"]))
        organization_id = uuid.UUID(str(payload["org_id"]))
        OrgRole(str(payload["role"]))
        token_version = int(payload["ver"])
    except (KeyError, ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed token claims",
        ) from exc

    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if user is None or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Inactive or missing user")

    if user.token_version != token_version:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token has been revoked")

    # Set tenant RLS context before querying organization_memberships (which has FORCE RLS).
    await db.execute(
        text(
            "SELECT set_config('app.current_org_id', :org_id, true), "
            "set_config('app.is_platform_admin', 'false', true)"
        ),
        {"org_id": str(organization_id)},
    )

    membership = (
        await db.execute(
            select(OrganizationMembership).where(
                OrganizationMembership.user_id == user.id,
                OrganizationMembership.organization_id == organization_id,
            )
        )
    ).scalar_one_or_none()
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User is not an active member of this organization",
        )

    organization = (
        await db.execute(
            select(Organization).where(
                Organization.id == organization_id,
                Organization.is_active.is_(True),
            )
        )
    ).scalar_one_or_none()
    if organization is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Organization is inactive")

    return AuthContext(
        user_id=user.id,
        organization_id=organization_id,
        role=membership.role,
        token_version=user.token_version,
        is_platform_admin=False,
    )


async def get_tenant_db(
    auth: AuthContext = Depends(get_auth_context),
    db: AsyncSession = Depends(get_db),
) -> AsyncSession:
    await db.execute(
        text(
            "SELECT set_config('app.current_org_id', :org_id, true), "
            "set_config('app.is_platform_admin', :is_admin, true)"
        ),
        {
            "org_id": str(auth.organization_id),
            "is_admin": "true" if auth.is_platform_admin else "false",
        },
    )
    return db


def require_roles(*allowed_roles: OrgRole):
    allowed_set = set(allowed_roles)

    async def _dependency(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if auth.role not in allowed_set:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this action",
            )
        return auth

    return _dependency


def require_min_role(min_role: OrgRole):
    min_rank = ROLE_RANK[min_role]

    async def _dependency(auth: AuthContext = Depends(get_auth_context)) -> AuthContext:
        if ROLE_RANK[auth.role] < min_rank:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Role level is below required threshold",
            )
        return auth

    return _dependency