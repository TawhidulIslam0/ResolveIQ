# Backend API

Base URL: `http://127.0.0.1:8000`. Interactive OpenAPI is available at `/docs`.
All application endpoints are under `/api/v1` except health endpoints.

## Health

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/healthz` | Liveness; does not depend on downstream services |
| `GET` | `/readyz` | Readiness for PostgreSQL, Redis, and Kafka; returns 503 when any is unreachable |

## Authentication

| Method | Path | Auth | Purpose |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | No | Create a user, organization, owner membership, and token pair |
| `POST` | `/api/v1/auth/login` | No | Authenticate by email/password; optional organization slug |
| `POST` | `/api/v1/auth/refresh` | No | Rotate a refresh token; reuse of a revoked token invalidates that org's active refresh tokens |
| `POST` | `/api/v1/auth/logout` | No | Revoke the supplied refresh token |
| `POST` | `/api/v1/auth/revoke-all` | Bearer | Revoke all of the current user's sessions and access tokens |
| `POST` | `/api/v1/auth/switch-org` | Bearer | Issue a token pair for another organization membership |

Registration accepts `email`, `password` (12–128 characters), `full_name`,
`organization_name`, and a lowercase hyphenated `organization_slug`. The
response includes an access token, refresh token, expiry, organization ID, and
role. Send access tokens as `Authorization: Bearer <access_token>`.

## Incidents

All incident paths require a bearer token. Read access is available to active
organization members. Mutations require at least `incident_manager`; deletion
requires `admin` or `owner`.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/v1/incidents` | Create an incident |
| `GET` | `/api/v1/incidents` | List current-tenant incidents (`limit`, `offset`) |
| `GET` | `/api/v1/incidents/{incident_id}` | Retrieve a tenant-scoped incident |
| `PATCH` | `/api/v1/incidents/{incident_id}` | Update incident fields |
| `PATCH` | `/api/v1/incidents/{incident_id}/status` | Change status |
| `PUT` | `/api/v1/incidents/{incident_id}/assign` | Set or clear assignee/team |
| `POST` | `/api/v1/incidents/{incident_id}/resolve` | Resolve and timestamp the incident |
| `POST` | `/api/v1/incidents/{incident_id}/analysis` | Return schema-validated AI or explicit rules fallback analysis |
| `DELETE` | `/api/v1/incidents/{incident_id}` | Delete an incident (admin/owner only) |

Incident status values are `NEW`, `TRIAGING`, `INVESTIGATING`, `IDENTIFIED`,
`MONITORING`, `RESOLVED`, and `CLOSED`. Severity values are `SEV1` through
`SEV4`. Every incident mutation stores its versioned event in the transactional
outbox before committing.

## Error behavior

Validation errors return 422. Missing/invalid/revoked access tokens return 401;
role failures return 403; incidents outside the active tenant return 404.
Unhandled failures are logged and return a request/correlation ID without
exposing internal exception details.
