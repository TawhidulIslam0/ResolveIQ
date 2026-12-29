# Implementation roadmap

## Milestone 0 — Local foundation
- [x] React + TypeScript app shell and incident dashboard
- [x] FastAPI API and incident CRUD
- [x] PostgreSQL persistence
- [x] Docker Compose for PostgreSQL, Redis, Kafka, API, frontend
- [x] Gemini / Hugging Face provider adapter and no-key fallback
- [x] Local uploads directory; no AWS requirement

## Milestone 1 — Correctness and developer experience
- Add Alembic migrations (replace development `create_all`).
- Add pytest async integration tests and frontend component tests.
- Add typed API client generation from OpenAPI.
- Add structured logging, request IDs, health/readiness endpoints.
- Add deterministic demo seed command.

## Milestone 2 — Identity and multi-tenancy
- Organizations, memberships, invitations, sessions, RBAC.
- Secure password hashing, access-token expiry, refresh rotation, logout/revocation.
- Tenant-scoped repositories, composite FKs, PostgreSQL RLS.
- Cross-tenant security tests.

## Milestone 3 — Reliable event backbone
- Define versioned event envelope and JSON schemas.
- Transactional outbox and publisher.
- Kafka topics, partition keys, consumer groups.
- Idempotent inbox, retries, DLQ, replay CLI.
- Integration tests with Testcontainers or Compose.

## Milestone 4 — Alert ingestion and incident correlation
- Signed provider webhooks and API keys per integration.
- Fingerprint-based deduplication and alert grouping.
- Alert-to-incident lifecycle and incident relationships.
- Service catalog and dependency graph.

## Milestone 5 — AI intelligence
- Provider adapter contract and provider health checks.
- Structured JSON schema validation for outputs.
- Embeddings and pgvector similarity search.
- Tenant-filtered RAG over runbooks and historical incidents.
- Human-reviewed recommendations, model/prompt provenance.
- Rule-based fallback and cost/quota guardrails.

## Milestone 6 — Assignment, SLA, workflow
- Skills, team capacity, on-call schedules.
- Explainable assignment scoring.
- SLA policy snapshots and scheduler.
- Versioned workflow definitions and execution engine.
- Safe action allowlist, approval gates, idempotent actions.

## Milestone 7 — Notifications and analytics
- Notification preferences, quiet hours, retry and delivery ledger.
- Email / chat integrations selected by the operator.
- MTTA, MTTR, recurrence, SLA compliance and service-level reporting.
- Materialized views or rollup tables for heavy analytics.

## Milestone 8 — Production hardening
- Rate limits, abuse controls, secrets management, CSP and secure headers.
- OpenTelemetry traces/metrics/logs; Prometheus/Grafana dashboards.
- Load, soak, chaos, restore, and failover tests.
- CI pipeline, image scanning, dependency pinning, SBOM.
- Kubernetes or a small VPS deployment only when needed.

## Definition of done for a feature
- API contract and authorization rules documented.
- Database migration and rollback plan included.
- Unit and integration tests cover success and failure paths.
- Auditability and telemetry added.
- Retry/idempotency behavior defined for side effects.
- Frontend loading, empty, error, and success states implemented.
