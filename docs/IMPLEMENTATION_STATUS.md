# Backend implementation status

This status describes code that exists in this repository; planned product
domains not listed below are not represented as implemented.

## Implemented

- FastAPI application with versioned auth and incident routes, correlation IDs,
  structured JSON logging, and liveness/readiness endpoints.
- Async SQLAlchemy sessions, environment-driven database URLs, async Alembic
  configuration, and a linear migration history through
  `0006_outbox_inbox_dlq`.
- PostgreSQL organization, user, membership, refresh-token, and incident
  tables. Tenant context is transaction-local; incident and membership APIs
  also include explicit organization filters.
- Password hashing with Argon2, user/organization registration, login, signed
  JWT access tokens, rotating hashed refresh tokens, refresh reuse detection,
  logout, all-session revocation, organization switching, and role thresholds
  for incident operations.
- Incident create/list/read/update, status changes, assignment, resolution,
  deletion, and tenant-scoped AI analysis.
- Transactional incident events written to the PostgreSQL outbox in the same
  transaction as the incident change. The publisher retries with bounded
  exponential backoff and jitter, publishes keyed/versioned Kafka envelopes,
  and records exhausted events in `dead_letter_events`.
- A generic Kafka consumer runner, transactional idempotency inbox, bounded
  handler retries, and database dead-letter storage. Handlers are provided by
  the application that calls the runner; no product-specific background
  consumer is registered yet.
- Redis, PostgreSQL, and Kafka connectivity checks in `/readyz`.
- Rule-based AI analysis fallback and optional Gemini/Hugging Face HTTP
  adapters. Provider responses are schema-validated; provider failures are
  logged and explicitly reported as fallback results.
- Focused PostgreSQL/Kafka integration coverage for registration, auth,
  refresh rotation/reuse, revocation, incident lifecycle, role restrictions,
  tenant filtering, event publication, consumer idempotency, and dead-letter
  behavior.

## Not implemented or not production-ready

- No invitations, password reset, email verification, membership administration,
  audit trail, or user-facing role-management endpoints.
- No product-specific Kafka event consumer or handler is registered. Consumer
  infrastructure is reusable plumbing, not an incident automation consumer.
- Redis is currently used for readiness only; application caching, rate limits,
  and distributed locking are not implemented.
- Dead-letter records are persisted for operator inspection, but no replay UI
  or management API is provided.
- No AI provider is contacted unless configured. AI output is advisory and has
  no automatic incident-changing actions.
- Compose's local PostgreSQL role is for development. PostgreSQL superusers
  bypass row-level security even with `FORCE ROW LEVEL SECURITY`; deploy with a
  dedicated non-superuser application role and a separate migration owner.
- The Compose file still includes the existing frontend service definition, but
  this work did not modify or validate frontend source code.

## Latest local verification

The backend was exercised with Python 3.14.2, PostgreSQL 16, Redis 7, and Kafka
4 from Docker Compose. See the task completion report for the exact commands
and test counts. Python 3.14 currently emits upstream deprecation warnings from
the pinned FastAPI/pytest-asyncio versions; the specific unset fixture-loop
scope warning has been eliminated.
