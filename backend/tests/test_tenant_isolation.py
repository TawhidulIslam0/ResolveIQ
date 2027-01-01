from __future__ import annotations

import uuid

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.core.security import create_access_token, hash_password
from app.db.session import get_db
from app.main import app
from app.models.auth import OrgRole, Organization, OrganizationMembership, User
from app.models.incident import Incident, Severity


@pytest.mark.asyncio
async def test_rls_and_rbac_cross_tenant_isolation() -> None:
    engine = create_async_engine(settings.database_url, future=True)
    SessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

    org_a_id = uuid.uuid4()
    org_b_id = uuid.uuid4()
    user_a_id = uuid.uuid4()
    user_b_id = uuid.uuid4()

    async with SessionLocal() as setup_db:
        await setup_db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))

        org_a = Organization(id=org_a_id, slug=f"org-a-{uuid.uuid4().hex[:8]}", name="Org A")
        org_b = Organization(id=org_b_id, slug=f"org-b-{uuid.uuid4().hex[:8]}", name="Org B")
        user_a = User(
            id=user_a_id,
            email=f"a-{uuid.uuid4().hex[:8]}@example.com",
            password_hash=hash_password("SecretPass123!"),
            full_name="Alice",
            token_version=0,
        )
        user_b = User(
            id=user_b_id,
            email=f"b-{uuid.uuid4().hex[:8]}@example.com",
            password_hash=hash_password("SecretPass123!"),
            full_name="Bob Viewer",
            token_version=0,
        )
        setup_db.add_all([org_a, org_b, user_a, user_b])
        await setup_db.flush()

        setup_db.add_all([
            OrganizationMembership(organization_id=org_a_id, user_id=user_a_id, role=OrgRole.ADMIN),
            OrganizationMembership(organization_id=org_b_id, user_id=user_b_id, role=OrgRole.VIEWER),
        ])
        await setup_db.flush()

        inc_a = Incident(organization_id=org_a_id, title="Org A DB Outage", severity=Severity.SEV1)
        inc_b = Incident(organization_id=org_b_id, title="Org B API Latency", severity=Severity.SEV4)
        setup_db.add_all([inc_a, inc_b])
        await setup_db.commit()

    async def override_get_db():
        async with SessionLocal() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db

    token_a = create_access_token(
        user_id=user_a_id,
        organization_id=org_a_id,
        role=OrgRole.ADMIN.value,
        token_version=0,
        secret_key=settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )
    token_b = create_access_token(
        user_id=user_b_id,
        organization_id=org_b_id,
        role=OrgRole.VIEWER.value,
        token_version=0,
        secret_key=settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )

    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            resp_a = await client.get("/api/v1/incidents", headers={"Authorization": f"Bearer {token_a}"})
            assert resp_a.status_code == 200
            titles_a = {item["title"] for item in resp_a.json()}
            assert titles_a == {"Org A DB Outage"}

            resp_b = await client.get("/api/v1/incidents", headers={"Authorization": f"Bearer {token_b}"})
            assert resp_b.status_code == 200
            titles_b = {item["title"] for item in resp_b.json()}
            assert titles_b == {"Org B API Latency"}

            # Viewer cannot create incidents (RBAC 403).
            forbidden = await client.post(
                "/api/v1/incidents",
                json={"title": "Unauthorized", "severity": "high"},
                headers={"Authorization": f"Bearer {token_b}"},
            )
            assert forbidden.status_code == 403

            # Org B viewer cannot delete Org A's incident.
            cross_delete = await client.delete(
                f"/api/v1/incidents/{inc_a.id}",
                headers={"Authorization": f"Bearer {token_b}"},
            )
            assert cross_delete.status_code in (403, 404)
    finally:
        app.dependency_overrides.clear()
        async with SessionLocal() as cleanup_db:
            await cleanup_db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
            await cleanup_db.execute(
                text("DELETE FROM organizations WHERE id IN (:a, :b)"),
                {"a": str(org_a_id), "b": str(org_b_id)},
            )
            await cleanup_db.execute(
                text("DELETE FROM users WHERE id IN (:a, :b)"),
                {"a": str(user_a_id), "b": str(user_b_id)},
            )
            await cleanup_db.commit()
        await engine.dispose()