# ResolveIQ

AI-assisted incident management starter built with React + TypeScript, FastAPI, PostgreSQL/pgvector, Redis, and Kafka. It is designed to run locally without AWS or any paid cloud infrastructure.

> This ZIP is a runnable foundation, not a claim that every enterprise module in the blueprint is already implemented. It includes incident CRUD, a local dashboard, configurable Gemini/Hugging Face AI adapters, PostgreSQL persistence, Redis, Kafka infrastructure, health checks, and a development roadmap.

## Requirements
- Docker Desktop with Compose
- Node.js 20+ (only if running the frontend outside Docker)
- Python 3.11+ (only if running the backend outside Docker)

## Quick start
1. Copy `.env.example` to `.env`.
2. Optionally set `AI_PROVIDER=gemini` and `GEMINI_API_KEY`, or `AI_PROVIDER=huggingface` and `HF_TOKEN`. Leave `AI_PROVIDER=none` to use deterministic rule-based fallback.
3. Run:
   ```bash
   docker compose up --build
   ```
4. Open frontend: http://localhost:5173
5. API docs: http://localhost:8000/docs
6. Health: http://localhost:8000/health

PostgreSQL is exposed on localhost:5433 to avoid clashing with a local PostgreSQL install. Redis is on 6379 and Kafka on 9092.

## AI provider notes
- Gemini uses Google's `generateContent` REST endpoint. Free-tier eligibility, model availability, and quotas depend on your Google AI Studio project and can change. See https://ai.google.dev/gemini-api/docs/pricing
- Hugging Face Inference Providers are not guaranteed to be free for Free accounts; the current pricing documentation says Free users have no included monthly Inference Provider credits. Choose a model/provider with an explicitly available free quota or use a provider key you already have. See https://huggingface.co/docs/inference-providers/pricing
- No AI key is required. The app falls back to rules-based classification and an explanatory analysis.
- Never commit `.env`; API keys remain server-side.

## What is included
- Incident create/list/detail/update/resolve endpoints
- Severity, priority, status, and incident-number handling
- PostgreSQL persistence with SQLAlchemy async
- AI provider interface with Gemini and Hugging Face-compatible chat completions adapters
- Rule-based fallback when AI is disabled or unavailable
- Frontend dashboard and incident creation form
- Docker Compose: PostgreSQL + pgvector, Redis, Kafka (KRaft), backend, frontend
- Local attachment directory mount (`./data/uploads`); no S3/AWS dependency

## Current limitations / next engineering milestones
- Authentication and tenant authorization are scaffolded as next steps, not yet production-ready. Do not expose this starter publicly with real customer data.
- Kafka and Redis are provisioned, but the initial incident API currently persists synchronously. Implement the transactional outbox + idempotent consumers before claiming reliable event-driven processing.
- Add Alembic migrations, tests, rate limits, audit log, RLS, workflow execution, SLA scheduler, notifications, and production secrets management before production deployment.

## Useful commands
```bash
docker compose logs -f backend
docker compose exec backend pytest
docker compose down
docker compose down -v  # deletes local database volumes
```
