# Backend setup (Windows PowerShell)

Run these commands from the repository root. The supported local interpreter is
Python 3.14; the virtual environment lives under `backend\.venv`.

## 1. Create the environment

```powershell
Set-Location 'C:\Users\Islam\OneDrive\Desktop\ResolveIQ-Starter'
py -3.14 -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
if (-not (Test-Path backend\.env)) {
    Copy-Item backend\.env.example backend\.env
}
```

`backend\.env.example` contains local-only values. Replace the JWT key with a
private random value before using any non-development environment. Do not commit
`backend\.env`.

## 2. Start local dependencies

Docker Desktop must be running. From the repository root:

```powershell
docker compose up -d postgres redis kafka
docker compose ps
```

PostgreSQL is exposed on `localhost:5433`, Redis on `localhost:6379`, and Kafka
on `localhost:9092`. Compose also supports omitting `backend\.env`; local
development defaults are used in that case.

## 3. Apply and inspect migrations

From the repository root:

```powershell
backend\.venv\Scripts\python.exe -m alembic current
backend\.venv\Scripts\python.exe -m alembic upgrade head
backend\.venv\Scripts\python.exe -m alembic current
```

The root `alembic.ini` points at `backend\alembic` so the requested command
works from the repository root. The backend-local `alembic.ini` is retained for
the Docker image and for commands run from `backend`.

## 4. Run checks

The root pytest configuration adds `backend` to Python's import path, so these
commands work from the repository root:

```powershell
backend\.venv\Scripts\python.exe -m pytest -v
backend\.venv\Scripts\python.exe -m compileall backend\app
```

The test suite includes PostgreSQL and Kafka integration tests. Keep all three
dependency containers running while running the suite. The explicit asyncio
fixture loop scope is `function`.

The same pytest configuration is found when running from `backend`:

```powershell
Set-Location 'C:\Users\Islam\OneDrive\Desktop\ResolveIQ-Starter\backend'
.\.venv\Scripts\python.exe -m pytest -v
.\.venv\Scripts\python.exe -m compileall app
.\.venv\Scripts\python.exe -m alembic current
```

## 5. Start the API

From the repository root, after applying migrations:

```powershell
backend\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload
```

Open `http://127.0.0.1:8000/docs`. Liveness is at `/healthz`; readiness checks
PostgreSQL, Redis, and Kafka at `/readyz`.

To run the containerized backend (which applies migrations before serving):

```powershell
docker compose up -d postgres redis kafka
docker compose up --build -d backend
docker compose logs -f backend
```

The backend container uses the Compose service hostnames (`postgres`,
`redis`, and `kafka:29092`); a local PowerShell process uses the host ports.

## Environment variables

Settings are read from process environment variables and `backend\.env`:

| Variable | Local default | Purpose |
|---|---|---|
| `APP_ENV` | `development` | Application environment |
| `JWT_SECRET_KEY` | Development-only key | JWT signing key; use a random key of at least 32 characters outside development |
| `DATABASE_URL` | `postgresql+asyncpg://resolveiq:resolveiq_dev@localhost:5433/resolveiq` | Async PostgreSQL URL |
| `REDIS_URL` | `redis://localhost:6379/0` | Redis connection |
| `KAFKA_BOOTSTRAP_SERVERS` | `localhost:9092` | Kafka bootstrap address |
| `KAFKA_EVENT_TOPIC` | `resolveiq.events.v1` | Versioned event topic |
| `AI_PROVIDER` | `none` | `none`, `gemini`, or `huggingface` |
| `GEMINI_API_KEY` | Empty | Optional Gemini key |
| `HF_TOKEN` | Empty | Optional Hugging Face token |

PowerShell environment overrides for one terminal:

```powershell
$secret = & .\backend\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(48))"
$env:JWT_SECRET_KEY = $secret
$env:DATABASE_URL = 'postgresql+asyncpg://resolveiq:resolveiq_dev@localhost:5433/resolveiq'
```

Never use the Compose development database credentials or development JWT key
for a production deployment.
