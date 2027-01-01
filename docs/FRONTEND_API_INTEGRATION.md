# Frontend API integration matrix

Base URL: `VITE_API_URL`, defaulting to `http://localhost:8000/api/v1`.
Bearer-protected requests use the in-memory access token. The frontend types
below follow the backend's generated OpenAPI schemas.

## Available backend contracts

| Feature | Endpoint(s) | Request/response | Frontend integration |
|---|---|---|---|
| Liveness | `GET /healthz` | `{ status, service }` | Dashboard connection indicator |
| Readiness | `GET /readyz` | `{ status, checks: { database, redis, kafka } }` | Dashboard dependency health |
| Register | `POST /auth/register` | `RegisterRequest` → `TokenPairResponse` | Registration/onboarding |
| Login | `POST /auth/login` | `LoginRequest` → `TokenPairResponse` | Login |
| Refresh | `POST /auth/refresh` | `{ refresh_token }` → `TokenPairResponse` | Automatic once after 401 |
| Logout | `POST /auth/logout` | `{ refresh_token }` → `{ revoked }` | Current-session logout |
| Revoke all | `POST /auth/revoke-all` | Bearer → `{ revoked }` | Profile/security action |
| Switch organization | `POST /auth/switch-org` | `{ organization_id }` → `TokenPairResponse` | Profile accepts a known UUID; no membership picker until discovery endpoint exists |
| List incidents | `GET /incidents?limit&offset` | `IncidentRead[]` | Dashboard and paginated incident list |
| Read incident | `GET /incidents/{incident_id}` | `IncidentRead` | Incident details |
| Create incident | `POST /incidents` | `IncidentCreate` → `IncidentRead` | Validated create form |
| Update incident | `PATCH /incidents/{incident_id}` | `IncidentUpdate` → `IncidentRead` | Edit title, description, severity, priority |
| Change status | `PATCH /incidents/{incident_id}/status` | `{ status }` → `IncidentRead` | Status transitions and reopen |
| Assign | `PUT /incidents/{incident_id}/assign` | `{ assigned_team?, assigned_to? }` → `IncidentRead` | Assignment fields |
| Resolve | `POST /incidents/{incident_id}/resolve` | No body → `IncidentRead` | Resolve action |
| Analyze | `POST /incidents/{incident_id}/analysis` | No body → `IncidentAnalysis` | AI/rules analysis with explicit mode and warning |
| Delete | `DELETE /incidents/{incident_id}` | No body → `204` | Admin/owner-only destructive action |

Incident statuses are `NEW`, `TRIAGING`, `INVESTIGATING`, `IDENTIFIED`,
`MONITORING`, `RESOLVED`, and `CLOSED`; severities are `SEV1` through `SEV4`.
List results have limit/offset pagination but no total count or server-side
search/filter/sort. The incident list implements search, date/service/team/
severity/status filters, and sorting locally within each fetched page; it does
not claim those controls are server-side.

## Missing backend contracts

The following requirements need backend endpoints and schemas before the
frontend can provide real, persistent feature workflows:

| Feature | Required contract |
|---|---|
| User profile | Authenticated `GET /users/me`, and profile update if editable; return stable user ID, full name, email, current organization and role |
| Organization selection | `GET /auth/organizations` or `GET /organizations/mine` listing memberships (ID, name, slug, role), plus defined switch behavior |
| Password recovery | Request-reset and token-validated reset endpoints; email delivery and token lifecycle |
| Alerts | Tenant-scoped list/detail/filter endpoints; status, source, fingerprint, timestamps, grouping, suppression, related incidents; conversion and rule CRUD if supported |
| Services | Tenant-scoped CRUD, owners, health/telemetry, dependency relationships, and incident history |
| Teams and responders | Team/member directory, membership roles, service ownership, assignment identity contract |
| On-call | Schedules, rotations, current responder, availability and escalation policy read/write APIs |
| SLAs | Policies, target configuration, incident SLA state/history, breach/deadline values and analytics |
| Workflows | Workflow CRUD, validated trigger/condition/action schemas, execution endpoint and execution history |
| AI intelligence | Analysis history, confidence/evidence/references, similar incidents, logs, remediation and postmortem generation |
| Knowledge base | Document/runbook CRUD, categories/tags, search and any semantic-search contract |
| Analytics | Tenant-scoped aggregate endpoints with time range and service/team/severity filters; metric definitions |
| Integrations | Integration catalog/configuration, secret write-only setup, status, webhook delivery history and test action |
| Notifications | Tenant/user-scoped list, read/unread mutation, preferences and history |
| Audit logs | Tenant-scoped actor/action/resource/time/metadata records with filters and pagination |
| Comments and tasks | Incident-scoped comment/task CRUD and activity history/timeline |
| Incident pagination | Total count or cursor contract, and server-side search/filter/sort fields if needed at scale |

The UI must not send secrets back from integration reads, present AI
hypotheses as confirmed facts, or display derived metrics as backend-provided
measurements unless the corresponding contract exists.
