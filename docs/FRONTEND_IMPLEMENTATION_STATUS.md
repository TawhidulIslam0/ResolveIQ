# Frontend implementation status

## Inspection baseline

The existing frontend is a small Vite/React/TypeScript application with one
dashboard and incident modal in `frontend/src/App.tsx`, one hand-written
stylesheet, and a fetch wrapper in `frontend/src/lib/api.ts`. It has no router,
auth state, query cache, form validation, component tests, or feature modules.
The dashboard contains hardcoded organization/user/service labels, blank
telemetry cards, and demo-only copy. Its analysis call uses `/analyze`, while
the actual backend route is `/analysis`.

The backend OpenAPI document was generated from `app.openapi()` and its
routers, schemas, authorization dependencies, and SQLAlchemy entities were
inspected directly. The backend currently exposes:

- Health/readiness: `GET /healthz`, `GET /readyz`.
- Authentication: register, login, refresh, logout, revoke all sessions, and
  switch organization under `/api/v1/auth`.
- Tenant-scoped incidents: list (limit/offset), read, create, update, status,
  assign, resolve, analyze, and delete under `/api/v1/incidents`.
- Incident mutations require `incident_manager` or higher; deletion requires
  `admin` or `owner`. Any active tenant member can read incidents.

The backend does not currently expose organization/member discovery, user
profile, password reset, alert, service, team, on-call, SLA, workflow, knowledge
base, analytics, integration, notification, or audit-log endpoints.

## Implementation progress

| Area | Status |
|---|---|
| Project inspection and OpenAPI verification | Complete |
| Frontend API integration matrix | Complete |
| Authentication, in-memory token rotation, and protected routes | Complete |
| Protected shell and role-aware incident actions | Complete |
| Incident dashboard, list, detail, mutations, and analysis | Complete for exposed API |
| Explicit unavailable states for unsupported backend modules | Complete |
| Responsive styling and dark/light theme control | Complete |
| Automated tests, strict TypeScript, and production build | Complete |
| README and final status update | Complete |

No mocked production metrics or simulated backend features are planned. Pages
whose APIs do not exist will state that limitation and link to the integration
matrix rather than showing fabricated records or working-looking controls.

## Delivered routes

| Route | Behavior |
|---|---|
| `/login`, `/register` | Validated auth forms using backend schemas |
| `/forgot-password`, `/reset-password` | Explicitly unavailable until backend reset/email endpoints exist |
| `/` | Live incident/readiness dashboard and incident-derived charts |
| `/incidents` | API list with limit/offset paging and local-page search, date/service/team/severity/status filters, sorting |
| `/incidents/:id` | Tenant-scoped detail, edit, assignment, status, resolve/reopen, analysis, authorized delete |
| `/ai` | On-demand analysis for a current incident; only features returned by analysis API |
| `/analytics` | Local filters/charts/CSV over the latest up to 500 real incident records |
| `/profile` | Auth response identity, UUID-based org switching, logout, revoke-all |
| Alerts/services/teams/on-call/SLA/workflows/knowledge/integrations/notifications/audit logs | Capability explanation with missing backend contracts; no pretend workflows |

The service graph uses no fabricated nodes: React Flow integration is deferred
because the backend has no service or dependency relationship endpoint.

## Validation

- `npm run build`: passed (`tsc -b` plus Vite production build).
- `npx tsc --noEmit`: passed.
- `npm run test`: 13 tests passed across 3 files covering auth session,
  API refresh/error/incident operations, form validation/registration, and
  role thresholds.
- `npm audit`: zero known vulnerabilities.
- Docker image build and live Compose smoke test passed; `/readyz` returned
  `ready` for PostgreSQL, Redis, and Kafka; the browser loaded login and
  registration routes at desktop and mobile viewport sizes.
- Browser login smoke test sent an invalid, non-account credential and received
  the backend's 401 response; no real user credentials were used.

The backend only allows the default `http://localhost:5173` CORS origin; use
`localhost` rather than `127.0.0.1` when opening the Compose frontend unless
`CORS_ORIGINS` is configured accordingly.

## Security and session constraints

The backend returns bearer access and refresh tokens in JSON and does not
provide an HttpOnly-cookie/BFF session. The frontend keeps both tokens in
memory only, uses the refresh endpoint after an access-token 401, and clears
the in-memory session if rotation fails. A full page reload therefore requires
signing in again; tokens are not persisted to local or session storage.

The backend returns an organization ID and role, but no user profile or list of
organization memberships. The frontend can show current-session organization
and role information; it cannot safely populate an organization picker or a
profile editor from the available API.
