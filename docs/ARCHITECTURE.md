# ResolveIQ architecture notes

## Local-first, cloud-independent deployment
The project has no AWS dependencies. PostgreSQL/pgvector, Redis, Kafka, API, and web UI run in Docker Compose. Uploads are mounted from `./data/uploads` and must be backed up by the operator. For a hosted deployment later, choose a provider independently; the application does not assume one.

## Service evolution plan
Keep the initial FastAPI code as a modular monolith with bounded contexts:
- identity / tenancy
- incidents and alert ingestion
- intelligence and knowledge retrieval
- assignment and on-call
- workflow and SLA
- notifications and integrations
- analytics and audit

Extract a bounded context into a separate process only when it needs independent scaling, deployment, security isolation, or failure containment. Preserve contracts using versioned Kafka events.

## Reliability foundation and follow-up
The backend now writes incident changes and versioned event envelopes to a
transactional PostgreSQL outbox. A Kafka publisher leases events, waits for
broker acknowledgement, retries with bounded exponential backoff and jitter,
and stores exhausted messages in a database dead-letter table. A generic
consumer runner uses a transactional inbox to suppress duplicate events and
persists exhausted handler failures for inspection.

Still needed for production: register domain-specific consumers; define
payload schemas per event type; add dead-letter replay/management, outbox age
and consumer lag metrics, dashboards, and a schema registry or formally
versioned JSON Schema/Avro contracts.

## Tenant isolation and production follow-up
The current backend has users, organizations, memberships, role-based incident
permissions, transaction-local tenant context, explicit tenant filters, and
PostgreSQL RLS on tenant-owned tables. Tenant identity comes from a validated
membership, not a client-supplied organization ID.

Before multi-user production deployment:
- use a dedicated non-superuser runtime database role (PostgreSQL superusers
  bypass RLS);
- add invitations, membership administration, and a complete audit trail;
- add cross-tenant tests for any future exports, WebSockets, caches, or vector
  retrieval;
- scope future Redis keys, object paths, and search filters by tenant.

## AI boundaries
`app/services/ai.py` isolates provider-specific calls. Keep the core incident service independent of vendor SDKs. Add structured-output validation, prompt versioning, token/time budgets, provider timeout and circuit breaker, redaction, and human approval before actions. Store provenance for every AI suggestion.

## Database growth
Start with PostgreSQL. Add indexes based on query plans. Partition append-heavy audit/event tables when volume justifies it. Add read replicas only when read pressure warrants them. Use pgBouncer or an equivalent pooler for larger deployments. Back up and test restores.
