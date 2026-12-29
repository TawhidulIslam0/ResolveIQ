import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest.mark.asyncio
async def test_healthz_and_correlation_headers():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/healthz", headers={"X-Correlation-ID": "corr-123"})
    assert res.status_code == 200
    assert res.headers["X-Correlation-ID"] == "corr-123"
    assert res.headers.get("X-Request-ID")