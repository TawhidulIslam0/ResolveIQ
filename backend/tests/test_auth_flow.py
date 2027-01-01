from __future__ import annotations

import uuid

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.core.security import hash_password
from app.db.session import get_db
from app.main import app
from app.models.auth import OrgRole, Organization, OrganizationMembership, User


@pytest.mark.asyncio
async def test_refresh_rotation_reuse_detection_and_switch_org() -> None:
    engine = create_async_engine(settings.database_url, future=True)
    SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

    org_1_id = uuid.uuid4()
    org_2_id = uuid.uuid4()
    user_id = uuid.uuid4()
    email = f"auth-{uuid.uuid4().hex[:8]}@example.com"
    password = "StrongPassword123!"

    async with SessionLocal() as setup_db:
        await setup_db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
        org_1 = Organization(id=org_1_id, slug=f"org1-{uuid.uuid4().hex[:6]}", name="Org One")
        org_2 = Organization(id=org_2_id, slug=f"org2-{uuid.uuid4().hex[:6]}", name="Org Two")
        user = User(
            id=user_id,
            email=email,
            password_hash=hash_password(password),
            full_name="Auth Tester",
            token_version=0,
        )
        setup_db.add_all([org_1, org_2, user])
        await setup_db.flush()
        setup_db.add_all([
            OrganizationMembership(organization_id=org_1_id, user_id=user_id, role=OrgRole.OWNER),
            OrganizationMembership(organization_id=org_2_id, user_id=user_id, role=OrgRole.VIEWER),
        ])
        await setup_db.commit()

    async def override_get_db():
        async with SessionLocal() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db

    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            # 1. Login
            login_resp = await client.post(
                "/api/v1/auth/login",
                json={"email": email, "password": password, "organization_slug": org_1.slug},
            )
            assert login_resp.status_code == 200
            tokens_1 = login_resp.json()
            assert tokens_1["organization_id"] == str(org_1_id)

            # 2. Rotate refresh token
            refresh_resp = await client.post(
                "/api/v1/auth/refresh",
                json={"refresh_token": tokens_1["refresh_token"]},
            )
            assert refresh_resp.status_code == 200
            tokens_2 = refresh_resp.json()
            assert tokens_2["refresh_token"] != tokens_1["refresh_token"]

            # 3. Reuse old refresh token -> 401
            reuse_resp = await client.post(
                "/api/v1/auth/refresh",
                json={"refresh_token": tokens_1["refresh_token"]},
            )
            assert reuse_resp.status_code == 401

            # 4. Switch org using valid access token
            switch_resp = await client.post(
                "/api/v1/auth/switch-org",
                json={"organization_id": str(org_2_id)},
                headers={"Authorization": f"Bearer {tokens_2['access_token']}"},
            )
            assert switch_resp.status_code == 200
            assert switch_resp.json()["organization_id"] == str(org_2_id)
            assert switch_resp.json()["role"] == OrgRole.VIEWER.value

            revoked = await client.post(
                "/api/v1/auth/revoke-all",
                headers={"Authorization": f"Bearer {switch_resp.json()['access_token']}"},
            )
            assert revoked.status_code == 200
            denied = await client.get(
                "/api/v1/incidents",
                headers={"Authorization": f"Bearer {switch_resp.json()['access_token']}"},
            )
            assert denied.status_code == 401
    finally:
        app.dependency_overrides.clear()
        async with SessionLocal() as cleanup_db:
            await cleanup_db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
            await cleanup_db.execute(
                text("DELETE FROM organizations WHERE id IN (:a, :b)"),
                {"a": str(org_1_id), "b": str(org_2_id)},
            )
            await cleanup_db.execute(
                text("DELETE FROM users WHERE id = :u"),
                {"u": str(user_id)},
            )
            await cleanup_db.commit()
        await engine.dispose()