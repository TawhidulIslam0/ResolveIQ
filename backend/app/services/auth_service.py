from __future__ import annotations

import uuid
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.security import (
    create_access_token,
    hash_refresh_token,
    new_refresh_token,
    refresh_expiry,
    verify_password,
)
from app.models.auth import OrgRole, Organization, OrganizationMembership, RefreshToken, User


async def _allow_unscoped_auth_queries(db: AsyncSession) -> None:
    await db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))


async def _issue_token_pair(
    db: AsyncSession,
    *,
    user: User,
    membership: OrganizationMembership,
    replaced_token_id: uuid.UUID | None = None,
) -> tuple[str, str]:
    raw_refresh, refresh_hash = new_refresh_token()
    refresh_row = RefreshToken(
        user_id=user.id,
        organization_id=membership.organization_id,
        token_hash=refresh_hash,
        expires_at=refresh_expiry(settings.refresh_token_expire_days),
    )
    db.add(refresh_row)
    await db.flush()

    if replaced_token_id is not None:
        await db.execute(
            update(RefreshToken)
            .where(RefreshToken.id == replaced_token_id)
            .values(
                revoked_at=datetime.now(timezone.utc),
                replaced_by_id=refresh_row.id,
            )
        )

    access_token = create_access_token(
        user_id=user.id,
        organization_id=membership.organization_id,
        role=membership.role.value if hasattr(membership.role, "value") else str(membership.role),
        token_version=user.token_version,
        secret_key=settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
        expires_minutes=settings.access_token_expire_minutes,
    )
    return access_token, raw_refresh


async def login_user(
    db: AsyncSession,
    *,
    email: str,
    password: str,
    organization_slug: str | None = None,
) -> dict:
    await _allow_unscoped_auth_queries(db)
    normalized_email = email.strip().lower()
    user = (
        await db.execute(select(User).where(User.email == normalized_email))
    ).scalar_one_or_none()
    if user is None or not user.is_active or not verify_password(password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    stmt = (
        select(OrganizationMembership, Organization)
        .join(Organization, Organization.id == OrganizationMembership.organization_id)
        .where(
            OrganizationMembership.user_id == user.id,
            Organization.is_active.is_(True),
        )
    )
    if organization_slug:
        stmt = stmt.where(Organization.slug == organization_slug)

    row = (await db.execute(stmt.order_by(OrganizationMembership.created_at.asc()))).first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No active organization membership")

    membership = row[0]
    access_token, raw_refresh = await _issue_token_pair(db, user=user, membership=membership)
    await db.commit()

    return {
        "access_token": access_token,
        "refresh_token": raw_refresh,
        "token_type": "bearer",
        "expires_in": settings.access_token_expire_minutes * 60,
        "organization_id": membership.organization_id,
        "role": membership.role.value if hasattr(membership.role, "value") else str(membership.role),
    }


async def rotate_refresh_token(db: AsyncSession, *, raw_refresh_token: str) -> dict:
    await _allow_unscoped_auth_queries(db)
    token_hash = hash_refresh_token(raw_refresh_token)
    token_row = (
        await db.execute(
            select(RefreshToken)
            .where(RefreshToken.token_hash == token_hash)
            .with_for_update()
        )
    ).scalar_one_or_none()
    if token_row is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    now = datetime.now(timezone.utc)
    if token_row.revoked_at is not None:
        # Reuse detected: revoke all active tokens for this user in this org.
        await db.execute(
            update(RefreshToken)
            .where(
                RefreshToken.user_id == token_row.user_id,
                RefreshToken.organization_id == token_row.organization_id,
                RefreshToken.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
        await db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token reuse detected")

    if token_row.expires_at <= now:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token expired")

    user = (await db.execute(select(User).where(User.id == token_row.user_id))).scalar_one_or_none()
    membership = (
        await db.execute(
            select(OrganizationMembership).where(
                OrganizationMembership.user_id == token_row.user_id,
                OrganizationMembership.organization_id == token_row.organization_id,
            )
        )
    ).scalar_one_or_none()
    if user is None or not user.is_active or membership is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session no longer valid")

    access_token, raw_refresh = await _issue_token_pair(
        db,
        user=user,
        membership=membership,
        replaced_token_id=token_row.id,
    )
    await db.commit()

    return {
        "access_token": access_token,
        "refresh_token": raw_refresh,
        "token_type": "bearer",
        "expires_in": settings.access_token_expire_minutes * 60,
        "organization_id": membership.organization_id,
        "role": membership.role.value if hasattr(membership.role, "value") else str(membership.role),
    }


async def logout_refresh_token(db: AsyncSession, *, raw_refresh_token: str) -> None:
    await _allow_unscoped_auth_queries(db)
    token_hash = hash_refresh_token(raw_refresh_token)
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.token_hash == token_hash, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(timezone.utc))
    )
    await db.commit()


async def revoke_user_sessions(db: AsyncSession, *, user_id: uuid.UUID) -> None:
    await _allow_unscoped_auth_queries(db)
    user = (
        await db.execute(select(User).where(User.id == user_id).with_for_update())
    ).scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Inactive user")
    user.token_version += 1
    await db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
        .values(revoked_at=datetime.now(timezone.utc))
    )
    await db.commit()


async def switch_organization(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    target_organization_id: uuid.UUID,
) -> dict:
    await _allow_unscoped_auth_queries(db)
    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if user is None or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Inactive user")

    row = (
        await db.execute(
            select(OrganizationMembership, Organization)
            .join(Organization, Organization.id == OrganizationMembership.organization_id)
            .where(
                OrganizationMembership.user_id == user_id,
                OrganizationMembership.organization_id == target_organization_id,
                Organization.is_active.is_(True),
            )
        )
    ).first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not a member of target organization")

    membership = row[0]
    access_token, raw_refresh = await _issue_token_pair(db, user=user, membership=membership)
    await db.commit()

    return {
        "access_token": access_token,
        "refresh_token": raw_refresh,
        "token_type": "bearer",
        "expires_in": settings.access_token_expire_minutes * 60,
        "organization_id": membership.organization_id,
        "role": membership.role.value if hasattr(membership.role, "value") else str(membership.role),
    }


async def register_user(
    db: AsyncSession,
    *,
    email: str,
    password_hash: str,
    full_name: str,
    organization_name: str,
    organization_slug: str,
) -> dict:
    await _allow_unscoped_auth_queries(db)
    user = User(email=email.strip().lower(), password_hash=password_hash, full_name=full_name.strip())
    organization = Organization(slug=organization_slug.strip().lower(), name=organization_name.strip())
    db.add_all([user, organization])
    try:
        await db.flush()
        membership = OrganizationMembership(
            user_id=user.id,
            organization_id=organization.id,
            role=OrgRole.OWNER,
        )
        db.add(membership)
        await db.flush()
        access_token, raw_refresh = await _issue_token_pair(db, user=user, membership=membership)
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email or organization slug is already registered",
        ) from exc

    return {
        "access_token": access_token,
        "refresh_token": raw_refresh,
        "token_type": "bearer",
        "expires_in": settings.access_token_expire_minutes * 60,
        "organization_id": organization.id,
        "role": OrgRole.OWNER.value,
    }