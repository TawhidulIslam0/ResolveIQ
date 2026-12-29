# Database design target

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
