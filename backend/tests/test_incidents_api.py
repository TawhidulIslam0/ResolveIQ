import uuid

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.db.session import get_db
from app.main import app


@pytest.mark.asyncio
async def test_healthz_and_correlation_headers():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/healthz", headers={"X-Correlation-ID": "corr-123"})
    assert res.status_code == 200
    assert res.headers["X-Correlation-ID"] == "corr-123"
    assert res.headers.get("X-Request-ID")


@pytest.mark.asyncio
async def test_register_and_incident_lifecycle() -> None:
    engine = create_async_engine(settings.database_url, future=True)
    session_local = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)

    async def override_get_db():
        async with session_local() as session:
            yield session

    app.dependency_overrides[get_db] = override_get_db
    email = f"incident-{uuid.uuid4().hex}@example.com"
    organization_slug = f"incident-{uuid.uuid4().hex[:12]}"

    try:
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
        ) as client:
            registration = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": email.upper(),
                    "password": "LongEnoughPassword123!",
                    "full_name": "Integration Owner",
                    "organization_name": "Lifecycle Test",
                    "organization_slug": organization_slug,
                },
            )
            assert registration.status_code == 201
            token = registration.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}
            duplicate = await client.post(
                "/api/v1/auth/register",
                json={
                    "email": email,
                    "password": "LongEnoughPassword123!",
                    "full_name": "Duplicate Owner",
                    "organization_name": "Duplicate",
                    "organization_slug": organization_slug,
                },
            )
            assert duplicate.status_code == 409

            ready = await client.get("/readyz")
            assert ready.status_code == 200
            assert ready.json()["checks"] == {
                "database": "ok",
                "redis": "ok",
                "kafka": "ok",
            }

            create = await client.post(
                "/api/v1/incidents",
                headers=headers,
                json={"title": "Database outage", "severity": "SEV1"},
            )
            assert create.status_code == 201
            incident = create.json()
            incident_id = incident["id"]
            assert incident["incident_number"] > 0

            listed = await client.get("/api/v1/incidents", headers=headers)
            assert [item["id"] for item in listed.json()] == [incident_id]

            detail = await client.get(f"/api/v1/incidents/{incident_id}", headers=headers)
            assert detail.status_code == 200
            analysis = await client.post(
                f"/api/v1/incidents/{incident_id}/analysis",
                headers=headers,
            )
            assert analysis.status_code == 200
            assert analysis.json()["mode"] == "fallback"

            updated = await client.patch(
                f"/api/v1/incidents/{incident_id}",
                headers=headers,
                json={"title": "Database outage - confirmed"},
            )
            assert updated.json()["title"] == "Database outage - confirmed"
            null_title = await client.patch(
                f"/api/v1/incidents/{incident_id}",
                headers=headers,
                json={"title": None},
            )
            assert null_title.status_code == 422

            assigned = await client.put(
                f"/api/v1/incidents/{incident_id}/assign",
                headers=headers,
                json={"assigned_team": "Platform", "assigned_to": "on-call@example.com"},
            )
            assert assigned.json()["assigned_to"] == "on-call@example.com"

            status_change = await client.patch(
                f"/api/v1/incidents/{incident_id}/status",
                headers=headers,
                json={"status": "INVESTIGATING"},
            )
            assert status_change.json()["status"] == "INVESTIGATING"

            resolved = await client.post(
                f"/api/v1/incidents/{incident_id}/resolve",
                headers=headers,
            )
            assert resolved.json()["status"] == "RESOLVED"
            assert resolved.json()["resolved_at"] is not None
            resolution_time = resolved.json()["resolved_at"]
            closed = await client.patch(
                f"/api/v1/incidents/{incident_id}/status",
                headers=headers,
                json={"status": "CLOSED"},
            )
            assert closed.json()["resolved_at"] == resolution_time
    finally:
        app.dependency_overrides.clear()
        async with session_local() as cleanup_db:
            await cleanup_db.execute(text("SELECT set_config('app.is_platform_admin', 'true', true)"))
            await cleanup_db.execute(
                text("DELETE FROM organizations WHERE slug = :slug"),
                {"slug": organization_slug},
            )
            await cleanup_db.commit()
        await engine.dispose()