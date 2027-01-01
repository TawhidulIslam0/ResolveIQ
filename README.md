# ResolveIQ

ResolveIQ is an incident-operations starter with a React/TypeScript/Vite
frontend and a FastAPI backend backed by PostgreSQL, Redis, and Kafka. The
frontend uses live API data for supported authentication, incidents, readiness,
incident analysis, and incident-derived reporting. Features without backend
contracts are identified in the UI rather than filled with demo data.

## Run with Docker Compose (Windows PowerShell)

Requirements: Docker Desktop with Compose. To optionally configure local
development values:

```powershell
Set-Location 'C:\Users\Islam\OneDrive\Desktop\ResolveIQ-Starter'
if (-not (Test-Path .\backend\.env)) {
    Copy-Item .\backend\.env.example .\backend\.env
}
docker compose up --build -d
docker compose ps
```

Open the frontend at <http://localhost:5173>, the interactive API docs at
<http://localhost:8000/docs>, and API readiness at
<http://localhost:8000/readyz>. Use `localhost` (rather than `127.0.0.1`) for
the frontend so the browser origin matches the backend's default CORS origin.
The first user can create an organization and owner account on the registration
page. Registration requires a 12-character password.

Stop containers without removing database volumes:

```powershell
docker compose stop
```

## Run the frontend locally

Keep PostgreSQL, Redis, Kafka, and the backend running in Compose. From a
second PowerShell terminal:

```powershell
Set-Location 'C:\Users\Islam\OneDrive\Desktop\ResolveIQ-Starter\frontend'
npm ci
npm run dev
```

Frontend checks:

```powershell
Set-Location 'C:\Users\Islam\OneDrive\Desktop\ResolveIQ-Starter\frontend'
npm run build
npm run test
npx tsc --noEmit
npm audit
```

Node.js 22 is recommended for the current Vite toolchain.

## Backend and API

The backend setup, migration, API and database instructions are in
[docs/BACKEND_SETUP.md](docs/BACKEND_SETUP.md),
[docs/API.md](docs/API.md), and [docs/DATABASE.md](docs/DATABASE.md). The API
integration inventory and known missing contracts are in
[docs/FRONTEND_API_INTEGRATION.md](docs/FRONTEND_API_INTEGRATION.md); current
frontend delivery status is in
[docs/FRONTEND_IMPLEMENTATION_STATUS.md](docs/FRONTEND_IMPLEMENTATION_STATUS.md).

## Current frontend capabilities

- Registration, login, refresh-token rotation, logout, session revocation, and
  organization switching by known organization UUID.
- Protected application routes with role-aware incident actions.
- Live incident dashboard, paginated incident list, create/detail/edit/status/
  assignment/resolve/reopen/delete actions, and backend incident analysis.
- Readiness status from PostgreSQL, Redis, and Kafka.
- Incident-derived analytics, client-side filters, and CSV export of fetched
  API records.
- Dark and light themes, responsive navigation, and loading/error/empty states.

Authentication tokens stay in memory only. Reloading the page signs the user
out; the backend currently returns JSON bearer tokens rather than supporting an
HttpOnly-cookie session.

## Known feature gaps

The backend has no alert, service catalog/dependency, team directory, on-call,
SLA, workflow, knowledge-base, notification, or audit-log endpoints. Password
recovery and user profile endpoints are also missing. Those screens explain the
specific API contracts needed; they do not simulate data or successful
operations. The dedicated AI page can call the current incident-analysis
endpoint, but analysis history, confidence, evidence links, and similar-incident
search are not available. Service dependency visualization is deferred until
the API returns real service relationships.
