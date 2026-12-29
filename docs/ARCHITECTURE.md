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

## Reliability design to implement next
1. Transactional outbox: write business data and an outbox record in one PostgreSQL transaction.
2. Outbox publisher: lease unpublished rows, publish to Kafka, mark published only after broker acknowledgement.
3. Idempotent consumer inbox: unique `(consumer_name, event_id)` record in the same transaction as consumer effects.
4. Retry with bounded exponential backoff and jitter; dead-letter after a defined maximum.
5. Correlation and causation IDs across API requests, events, and jobs.
6. Schema registry or versioned JSON Schema/Avro contracts.
7. Consumer lag, retry, DLQ, and outbox-age dashboards.

## Tenant isolation before production
The current demo is single-workspace and has no authentication. Before multi-user deployment:
- add organizations and organization_members;
- derive tenant identity from authenticated server-side membership, never trust a client-supplied organization ID;
- use composite tenant foreign keys and PostgreSQL RLS;
- set tenant context transaction-locally;
- test cross-tenant reads, writes, exports, WebSockets, caches, and vector retrieval;
- scope Redis keys, Kafka keys, object paths, and search filters by tenant.

## AI boundaries
`app/services/ai.py` isolates provider-specific calls. Keep the core incident service independent of vendor SDKs. Add structured-output validation, prompt versioning, token/time budgets, provider timeout and circuit breaker, redaction, and human approval before actions. Store provenance for every AI suggestion.

## Database growth
Start with PostgreSQL. Add indexes based on query plans. Partition append-heavy audit/event tables when volume justifies it. Add read replicas only when read pressure warrants them. Use pgBouncer or an equivalent pooler for larger deployments. Back up and test restores.
