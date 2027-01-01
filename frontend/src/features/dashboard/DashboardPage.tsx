import { useQuery } from '@tanstack/react-query';
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, Clock3, Plus, Server, ShieldAlert, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../auth/AuthProvider';
import { ErrorNotice, LoadingState, PageHeading } from '../../components/feedback';
import { api } from '../../lib/api';
import { canManageIncidents } from '../../lib/permissions';
import { IncidentCreateDialog } from '../incidents/IncidentCreateDialog';
import { useIncidentList } from '../../lib/incidents';
import type { Incident, IncidentStatus, Severity } from '../../lib/types';

const severityColors: Record<Severity, string> = {
  SEV1: '#f16b78',
  SEV2: '#f0a765',
  SEV3: '#e5c76d',
  SEV4: '#8295b4',
};

const statusOrder: IncidentStatus[] = [
  'NEW',
  'TRIAGING',
  'INVESTIGATING',
  'IDENTIFIED',
  'MONITORING',
  'RESOLVED',
  'CLOSED',
];

export function DashboardPage() {
  const { profile, role } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);
  const incidentsQuery = useIncidentList(100, 0);
  const readiness = useQuery({
    queryKey: ['dashboard', 'readiness'],
    queryFn: api.health.readiness,
    refetchInterval: 30_000,
    retry: 1,
  });
  const incidents = incidentsQuery.data ?? [];
  const openCount = incidents.filter((incident) => !['RESOLVED', 'CLOSED'].includes(incident.status)).length;
  const criticalCount = incidents.filter((incident) => incident.severity === 'SEV1' && !['RESOLVED', 'CLOSED'].includes(incident.status)).length;
  const resolvedCount = incidents.filter((incident) => incident.status === 'RESOLVED').length;
  const severityData = (['SEV1', 'SEV2', 'SEV3', 'SEV4'] as Severity[]).map((severity) => ({
    name: severity,
    value: incidents.filter((incident) => incident.severity === severity).length,
  })).filter((item) => item.value > 0);
  const statusData = statusOrder.map((status) => ({
    name: status.replace('_', ' '),
    total: incidents.filter((incident) => incident.status === status).length,
  })).filter((item) => item.total > 0);
  const firstName = profile?.fullName?.split(' ')[0] ?? profile?.email?.split('@')[0] ?? 'there';

  if (incidentsQuery.isPending) return <div className="page"><LoadingState label="Loading your incident workspace" /></div>;

  return (
    <div className="page">
      <PageHeading
        eyebrow="OPERATIONS OVERVIEW"
        title={`Good to see you, ${firstName}`}
        description="A live snapshot of incidents returned by your organization API."
        action={canManageIncidents(role) ? <button className="button button-primary" onClick={() => setCreateOpen(true)} type="button"><Plus size={16} /> New incident</button> : undefined}
      />
      {incidentsQuery.error && <ErrorNotice message={incidentsQuery.error.message} />}
      <div className="metric-grid">
        <MetricCard icon={AlertTriangle} label="Open incidents" value={incidentsQuery.error ? '—' : String(openCount)} detail={incidentsQuery.error ? 'Incident data unavailable' : `From ${incidents.length} latest records`} tone="violet" />
        <MetricCard icon={ShieldAlert} label="Open SEV1" value={incidentsQuery.error ? '—' : String(criticalCount)} detail={incidentsQuery.error ? 'Incident data unavailable' : 'Requires incident review'} tone="red" />
        <MetricCard icon={CheckCircle2} label="Resolved" value={incidentsQuery.error ? '—' : String(resolvedCount)} detail={incidentsQuery.error ? 'Incident data unavailable' : 'In the returned records'} tone="green" />
        <MetricCard
          icon={Server}
          label="Dependencies"
          value={readiness.data?.status === 'ready' ? 'Ready' : readiness.data?.status === 'not_ready' ? 'Degraded' : readiness.isError ? 'Unknown' : 'Checking'}
          detail={readiness.data ? Object.entries(readiness.data.checks).map(([name, status]) => `${name}: ${status}`).join(' · ') : 'Live readiness probe'}
          tone={readiness.data?.status === 'ready' ? 'green' : 'blue'}
        />
      </div>

      <section className="dashboard-grid">
        <article className="panel chart-panel">
          <div className="panel-heading"><div><h2>Severity distribution</h2><p>Breakdown of the latest returned incidents</p></div><span className="live-tag"><i /> LIVE API DATA</span></div>
          {severityData.length ? (
            <div className="chart-body">
              <div className="donut-wrap">
                <ResponsiveContainer width="100%" height={210}>
                  <PieChart>
                    <Pie data={severityData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={83} paddingAngle={4} stroke="none">
                      {severityData.map((item) => <Cell key={item.name} fill={severityColors[item.name as Severity]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: '#121c2c', border: '1px solid #2a3850', borderRadius: 8, color: '#e8eef8' }} />
                  </PieChart>
                </ResponsiveContainer>
                <span className="donut-total"><strong>{incidents.length}</strong><small>incidents</small></span>
              </div>
              <div className="legend-list">
                {severityData.map((item) => <div className="legend-row" key={item.name}><i style={{ background: severityColors[item.name as Severity] }} /><span>{item.name}</span><strong>{item.value}</strong></div>)}
              </div>
            </div>
          ) : <div className="chart-empty"><Activity size={21} /><strong>{incidentsQuery.error ? 'Incident data unavailable' : 'No incident data yet'}</strong><span>{incidentsQuery.error ? 'Severity metrics could not be loaded.' : 'When incidents exist, their API results appear here.'}</span></div>}
        </article>

        <article className="panel chart-panel">
          <div className="panel-heading"><div><h2>Incident lifecycle</h2><p>Current statuses in the returned records</p></div><Clock3 size={17} className="panel-icon" /></div>
          {statusData.length ? (
            <ResponsiveContainer height={230} width="100%">
              <BarChart data={statusData} layout="vertical" margin={{ left: 8, right: 12, top: 8, bottom: 8 }}>
                <CartesianGrid stroke="#202d41" horizontal={false} />
                <XAxis allowDecimals={false} axisLine={false} tick={{ fill: '#8291aa', fontSize: 10 }} tickLine={false} type="number" />
                <YAxis axisLine={false} dataKey="name" tick={{ fill: '#9aa8be', fontSize: 9 }} tickLine={false} type="category" width={95} />
                <Tooltip contentStyle={{ background: '#121c2c', border: '1px solid #2a3850', borderRadius: 8, color: '#e8eef8' }} />
                <Bar dataKey="total" fill="#8d7cff" radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : <div className="chart-empty"><Activity size={21} /><strong>{incidentsQuery.error ? 'Incident data unavailable' : 'Nothing to chart'}</strong><span>{incidentsQuery.error ? 'Status metrics could not be loaded.' : 'Status counts are based on live incident responses.'}</span></div>}
        </article>
      </section>

      <section className="panel recent-panel">
        <div className="panel-heading">
          <div><h2>Recent incidents</h2><p>Latest records from the current organization</p></div>
          <Link className="text-link" to="/incidents">All incidents <ArrowRight size={15} /></Link>
        </div>
        {incidentsQuery.error ? (
          <div className="table-empty"><p>Incident records could not be loaded.</p></div>
        ) : incidents.length === 0 ? (
          <div className="table-empty"><div className="empty-mark">—</div><strong>No incidents found</strong><span>Create an incident to start tracking response work.</span></div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>INCIDENT</th><th>SEVERITY</th><th>STATUS</th><th>SERVICE</th><th>ASSIGNEE</th><th>CREATED</th></tr></thead>
              <tbody>
                {incidents.slice(0, 6).map((incident) => <IncidentRow incident={incident} key={incident.id} />)}
              </tbody>
            </table>
          </div>
        )}
        {incidents.length === 100 && <div className="table-caption">Showing the latest 100 records; the API does not provide a total count.</div>}
      </section>
      {createOpen && <IncidentCreateDialog onClose={() => setCreateOpen(false)} />}
    </div>
  );
}

export function IncidentRow({ incident }: { incident: Incident }) {
  return (
    <tr>
      <td><Link className="incident-cell-link" to={`/incidents/${incident.id}`}><span className="incident-number">#{incident.incident_number}</span><strong>{incident.title}</strong></Link></td>
      <td><span className={`severity-badge ${incident.severity.toLowerCase()}`}><i />{incident.severity}</span></td>
      <td><span className={`status-badge ${incident.status.toLowerCase()}`}>{incident.status.replace('_', ' ')}</span></td>
      <td>{incident.service_name}</td>
      <td>{incident.assigned_to ?? <span className="muted-value">Unassigned</span>}</td>
      <td>{new Date(incident.created_at).toLocaleDateString()}</td>
    </tr>
  );
}

function MetricCard({
  icon: Icon,
  label,
  value,
  detail,
  tone,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  detail: string;
  tone: string;
}) {
  return (
    <article className="metric-card">
      <div className="metric-top"><span>{label}</span><span className={`metric-icon ${tone}`}><Icon size={17} /></span></div>
      <strong className="metric-value">{value}</strong>
      <span className="metric-detail">{detail}</span>
    </article>
  );
}
