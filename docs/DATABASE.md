# Database design target

## Current backend schema

The running backend currently migrates these tables:

| Table | Purpose |
|---|---|
| `organizations` | Tenant/workspace |
| `users` | Login identity and token version |
| `organization_memberships` | User-to-tenant role |
| `refresh_tokens` | Hashed, expiring, rotating refresh sessions |
| `incidents` | Tenant-scoped incident records |
| `outbox_events` | Transactional events waiting for Kafka publication |
| `consumer_inbox` | Consumer/event idempotency keys |
| `dead_letter_events` | Exhausted publisher/consumer records for operator inspection |

Migration revisions are linear: initial incidents, auth/multitenancy/RLS,
incident sequence and refresh self-reference, tenant/status index, redundant
lookup-index cleanup, then outbox/inbox/dead-letter. Migrations do not call
`create_all()`. The incident sequence migration initializes from the existing
maximum incident number and preserves existing incident rows.

From the repository root in PowerShell:

```powershell
backend\.venv\Scripts\python.exe -m alembic current
backend\.venv\Scripts\python.exe -m alembic upgrade head
backend\.venv\Scripts\python.exe -m alembic check
```

Downgrades are schema changes and can remove outbox/inbox/dead-letter data.
Review the target revision and take a backup before using `alembic downgrade`
against a database with data.

Runtime requests set `app.current_org_id` and `app.is_platform_admin`
transaction-locally. Tenant-owned read/write paths also filter by the
authenticated organization ID. For deployment, use a non-superuser runtime
database role; superusers bypass PostgreSQL RLS.

The remaining sections describe the broader future data model, not tables
claimed to exist in the current migrations.

The runnable starter currently creates an `incidents` table for local development. The full product should add these domain tables through Alembic migrations. All tenant-owned rows must carry `organization_id` and enforce tenant consistency with composite foreign keys and RLS.

| Domain | Tables |
|---|---|
| Identity | organizations, users, organization_members, roles, permissions, role_permissions, member_roles, refresh_tokens, invitations |
| Teams | teams, team_members, on_call_schedules, on_call_rotations, escalation_policies, escalation_steps |
| Services | services, service_dependencies, service_environments, service_health_events |
| Incidents | incidents, incident_assignments, incident_events, incident_notes, incident_tasks, incident_timeline, incident_alerts, incident_postmortems, incident_relationships |
| Alerts | alerts, alert_groups, alert_group_members, alert_rules, alert_ingestion_logs |
| SLA | sla_policies, incident_sla_instances, sla_events |
| AI | incident_embeddings, ai_analysis_runs, ai_recommendations, knowledge_documents, knowledge_chunks |
| Workflow | workflow_rules, workflow_versions, workflow_executions, workflow_execution_steps, workflow_execution_logs |
| Integrations | integrations, integration_credentials, webhook_endpoints, webhook_deliveries |
| Notifications | notification_preferences, notifications, notification_deliveries |
| Reliability | audit_logs, outbox_events, consumer_inbox, idempotency_keys, dead_letter_events |

Recommended incident fields: `id UUID`, `organization_id UUID`, `incident_number BIGINT`, `title`, `description`, `status`, `severity`, `priority`, `service_id`, `source`, `created_by`, `started_at`, `acknowledged_at`, `resolved_at`, `created_at`, `updated_at`, and `version` for optimistic concurrency.

Use UTC `TIMESTAMPTZ` for all timestamps. Use `JSONB` only for flexible provider payloads and configuration, not as a replacement for relational fields used in joins or filtering. Store file bytes outside PostgreSQL and keep metadata/checksums in the database.
