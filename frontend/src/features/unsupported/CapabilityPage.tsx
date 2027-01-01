import { ArrowRight, Blocks } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { PageHeading } from '../../components/feedback';

const capabilityDetails: Record<string, { title: string; description: string; endpoints: string[] }> = {
  alerts: { title: 'Alert management', description: 'The current API has no alert records, grouping, suppression, or alert-to-incident conversion routes.', endpoints: ['Tenant-scoped alert list/detail and filters', 'Alert state, source, fingerprint, and timestamps', 'Grouping/suppression information and incident relationships', 'Alert rule CRUD and conversion action'] },
  services: { title: 'Service catalog', description: 'Incidents accept a service-name string, but there is no service catalog or dependency graph contract.', endpoints: ['Service CRUD, owners, and health/telemetry', 'Service-to-service dependency relationships', 'Service incident history and ownership'] },
  teams: { title: 'Teams', description: 'Incident assignment stores free-text team and responder labels; no directory or membership endpoint exists.', endpoints: ['Tenant team and member directory', 'Team roles and service ownership', 'Stable responder identifiers and assignment validation'] },
  'on-call': { title: 'On-call management', description: 'Schedules, rotations, availability, and escalation policies are not exposed by the backend.', endpoints: ['Schedule and rotation read/write APIs', 'Current responder and availability', 'Escalation policy configuration'] },
  sla: { title: 'SLA management', description: 'No policy, deadline, breach, or SLA history endpoints are available.', endpoints: ['SLA policy CRUD and response/resolution targets', 'Incident deadline and active/breached/completed state', 'SLA history and aggregate metrics'] },
  workflows: { title: 'Workflow automation', description: 'There is no workflow persistence, validation, execution, or history API.', endpoints: ['Workflow CRUD with validated trigger/condition/action schemas', 'Execution action and idempotency behavior', 'Execution history and workflow status'] },
  knowledge: { title: 'Knowledge base', description: 'Runbooks, documents, categories, and search are not currently available from the API.', endpoints: ['Document and runbook CRUD', 'Category/tag and postmortem references', 'Search contract; semantic search if supported'] },
  integrations: { title: 'Integrations & API capability notes', description: 'Integration configuration, credentials, webhook delivery, and the backend gap matrix are not implemented as API features.', endpoints: ['Integration catalog and write-only secret setup', 'Webhook configuration and delivery history', 'Integration status and test action'] },
  notifications: { title: 'Notifications', description: 'No notification list, read state, preferences, or history routes are available.', endpoints: ['User/organization notification list and pagination', 'Read/unread mutation and preferences', 'Notification history'] },
  'audit-logs': { title: 'Audit logs', description: 'The current backend does not expose a tenant-scoped audit log.', endpoints: ['Actor, action, resource, timestamp, organization, and metadata records', 'Filtering and pagination'] },
};

export function CapabilityPage() {
  const { feature = '' } = useParams();
  const detail = capabilityDetails[feature] ?? capabilityDetails.integrations;
  return (
    <div className="page">
      <PageHeading eyebrow="BACKEND CONTRACT REQUIRED" title={detail.title} description={detail.description} />
      <section className="panel capability-panel">
        <span className="capability-icon"><Blocks size={20} /></span>
        <div className="eyebrow">NO MOCK DATA OR SIMULATED ACTIONS</div>
        <h2>This module is waiting on backend endpoints</h2>
        <p>These are the minimum contracts needed to build a persistent, tenant-scoped workflow:</p>
        <ul className="endpoint-list">{detail.endpoints.map((endpoint) => <li key={endpoint}>{endpoint}</li>)}</ul>
        <p className="doc-reference">The full requirements are tracked in <code>docs/FRONTEND_API_INTEGRATION.md</code>.</p>
        <div className="capability-links"><Link className="button button-secondary" to="/">Back to overview</Link><Link className="text-link" to="/incidents">Use supported incident workflows <ArrowRight size={15} /></Link></div>
      </section>
    </div>
  );
}
