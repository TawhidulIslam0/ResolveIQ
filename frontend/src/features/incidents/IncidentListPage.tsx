import { useEffect, useMemo, useState } from 'react';
import { Filter, Plus, Search, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { ErrorNotice, LoadingState, PageHeading } from '../../components/feedback';
import { canManageIncidents } from '../../lib/permissions';
import { useIncidentList } from '../../lib/incidents';
import type { IncidentStatus, Severity } from '../../lib/types';
import { IncidentRow } from '../dashboard/DashboardPage';
import { IncidentCreateDialog } from './IncidentCreateDialog';

const PAGE_SIZE = 50;
const statuses: IncidentStatus[] = ['NEW', 'TRIAGING', 'INVESTIGATING', 'IDENTIFIED', 'MONITORING', 'RESOLVED', 'CLOSED'];
const severities: Severity[] = ['SEV1', 'SEV2', 'SEV3', 'SEV4'];

export function IncidentListPage() {
  const { role } = useAuth();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [severity, setSeverity] = useState<Severity | 'ALL'>('ALL');
  const [status, setStatus] = useState<IncidentStatus | 'ALL'>('ALL');
  const [service, setService] = useState('ALL');
  const [team, setTeam] = useState('ALL');
  const [createdFrom, setCreatedFrom] = useState('');
  const [createdTo, setCreatedTo] = useState('');
  const [sort, setSort] = useState<'newest' | 'oldest' | 'severity' | 'priority'>('newest');
  const [createOpen, setCreateOpen] = useState(false);
  const page = Math.max(0, Number(params.get('page') ?? 0) || 0);
  const incidentsQuery = useIncidentList(PAGE_SIZE, page * PAGE_SIZE);
  const pageIncidents = incidentsQuery.data ?? [];
  const services = [...new Set(pageIncidents.map((incident) => incident.service_name).filter(Boolean))].sort();
  const teams = [...new Set(pageIncidents.map((incident) => incident.assigned_team).filter((value): value is string => Boolean(value)))].sort();

  useEffect(() => setQuery(params.get('q') ?? ''), [params]);

  const visible = useMemo(() => pageIncidents.filter((incident) => {
    const matchesText = `${incident.title} ${incident.service_name} ${incident.incident_number} ${incident.assigned_to ?? ''}`
      .toLowerCase()
      .includes(query.trim().toLowerCase());
    const createdAt = new Date(incident.created_at).getTime();
    const from = createdFrom ? new Date(`${createdFrom}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY;
    const to = createdTo ? new Date(`${createdTo}T23:59:59.999`).getTime() : Number.POSITIVE_INFINITY;
    return matchesText
      && (severity === 'ALL' || incident.severity === severity)
      && (status === 'ALL' || incident.status === status)
      && (service === 'ALL' || incident.service_name === service)
      && (team === 'ALL' || incident.assigned_team === team)
      && createdAt >= from
      && createdAt <= to;
  }).sort((left, right) => {
    if (sort === 'oldest') return left.created_at.localeCompare(right.created_at);
    if (sort === 'severity') return left.severity.localeCompare(right.severity) || right.created_at.localeCompare(left.created_at);
    if (sort === 'priority') return left.priority - right.priority || right.created_at.localeCompare(left.created_at);
    return right.created_at.localeCompare(left.created_at);
  }), [pageIncidents, query, severity, status, service, team, createdFrom, createdTo, sort]);

  function changePage(nextPage: number) {
    const next = new URLSearchParams(params);
    if (nextPage === 0) next.delete('page');
    else next.set('page', String(nextPage));
    setParams(next);
  }

  return (
    <div className="page">
      <PageHeading
        eyebrow="INCIDENT RESPONSE"
        title="Incidents"
        description="Review and coordinate tenant-scoped incidents."
        action={canManageIncidents(role) ? <button className="button button-primary" onClick={() => setCreateOpen(true)} type="button"><Plus size={16} /> Create incident</button> : undefined}
      />
      {incidentsQuery.error && <ErrorNotice message={incidentsQuery.error.message} />}

      <section className="panel incident-list-panel">
        <div className="list-toolbar">
          <label className="search-control">
            <Search size={16} />
            <input aria-label="Search current incident page" onChange={(event) => setQuery(event.target.value)} placeholder="Search title, service, ID, assignee" value={query} />
            {query && <button aria-label="Clear search" onClick={() => setQuery('')} type="button"><X size={14} /></button>}
          </label>
          <label className="filter-select"><Filter size={15} /><span className="sr-only">Filter severity</span><select aria-label="Filter severity" onChange={(event) => setSeverity(event.target.value as Severity | 'ALL')} value={severity}><option value="ALL">All severities</option>{severities.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="filter-select"><span className="sr-only">Filter status</span><select aria-label="Filter status" onChange={(event) => setStatus(event.target.value as IncidentStatus | 'ALL')} value={status}><option value="ALL">All statuses</option>{statuses.map((item) => <option key={item}>{item.replace('_', ' ')}</option>)}</select></label>
          <label className="filter-select"><span className="sr-only">Filter service</span><select aria-label="Filter service" onChange={(event) => setService(event.target.value)} value={service}><option value="ALL">All services</option>{services.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="filter-select"><span className="sr-only">Filter team</span><select aria-label="Filter team" onChange={(event) => setTeam(event.target.value)} value={team}><option value="ALL">All teams</option>{teams.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label className="date-filter"><span>From</span><input aria-label="Created from" onChange={(event) => setCreatedFrom(event.target.value)} type="date" value={createdFrom} /></label>
          <label className="date-filter"><span>To</span><input aria-label="Created to" onChange={(event) => setCreatedTo(event.target.value)} type="date" value={createdTo} /></label>
          <label className="filter-select"><span className="sr-only">Sort incidents</span><select aria-label="Sort incidents" onChange={(event) => setSort(event.target.value as typeof sort)} value={sort}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="severity">Highest severity</option><option value="priority">Highest priority</option></select></label>
        </div>
        <div className="filter-note">Search, filters, and sorting apply to this API page only. The backend supports limit/offset pagination but not server-side filtering.</div>
        {incidentsQuery.isPending ? <LoadingState label="Loading incidents" /> : incidentsQuery.error ? (
          <div className="table-empty"><strong>Incident list unavailable</strong><span>Check your session and API connection, then retry.</span><button className="button button-secondary" onClick={() => void incidentsQuery.refetch()} type="button">Retry</button></div>
        ) : visible.length === 0 ? (
          <div className="table-empty"><div className="empty-mark">—</div><strong>{incidentsQuery.data?.length ? 'No matching incidents' : 'No incidents yet'}</strong><span>{incidentsQuery.data?.length ? 'Adjust the search or filters for this page.' : 'There are no records in this API response.'}</span></div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>INCIDENT</th><th>SEVERITY</th><th>STATUS</th><th>SERVICE</th><th>ASSIGNEE</th><th>CREATED</th></tr></thead>
              <tbody>{visible.map((incident) => <IncidentRow incident={incident} key={incident.id} />)}</tbody>
            </table>
          </div>
        )}
        <div className="pagination">
          <span>Page {page + 1} · {visible.length} displayed</span>
          <div>
            <button className="button button-secondary button-small" disabled={page === 0 || incidentsQuery.isFetching} onClick={() => changePage(page - 1)} type="button">Previous</button>
            <button className="button button-secondary button-small" disabled={(incidentsQuery.data?.length ?? 0) < PAGE_SIZE || incidentsQuery.isFetching} onClick={() => changePage(page + 1)} type="button">Next</button>
          </div>
        </div>
      </section>
      {createOpen && <IncidentCreateDialog onClose={() => setCreateOpen(false)} />}
    </div>
  );
}
