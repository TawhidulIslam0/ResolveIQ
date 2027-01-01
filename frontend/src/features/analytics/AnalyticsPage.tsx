import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Download, FilterX } from 'lucide-react';
import { ErrorNotice, LoadingState, PageHeading } from '../../components/feedback';
import { useIncidentList } from '../../lib/incidents';
import type { Incident, IncidentStatus, Severity } from '../../lib/types';

const palette: Record<Severity, string> = {
  SEV1: '#f16b78',
  SEV2: '#f0a765',
  SEV3: '#e5c76d',
  SEV4: '#8295b4',
};

function safeCsvCell(value: unknown): string {
  const text = String(value ?? '').replace(/[\r\n]+/g, ' ');
  const protectedText = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${protectedText.replace(/"/g, '""')}"`;
}

function downloadCsv(rows: Incident[]) {
  const columns: (keyof Incident)[] = [
    'incident_number', 'title', 'status', 'severity', 'priority',
    'service_name', 'assigned_team', 'assigned_to', 'created_at', 'resolved_at',
  ];
  const content = [
    columns.map(safeCsvCell).join(','),
    ...rows.map((row) => columns.map((column) => safeCsvCell(row[column])).join(',')),
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'resolveiq-incidents.csv';
  anchor.click();
  URL.revokeObjectURL(url);
}

export function AnalyticsPage() {
  const query = useIncidentList(500, 0);
  const [severity, setSeverity] = useState<Severity | 'ALL'>('ALL');
  const [status, setStatus] = useState<IncidentStatus | 'ALL'>('ALL');
  const [service, setService] = useState('ALL');
  const [team, setTeam] = useState('ALL');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const source = query.data ?? [];
  const services = [...new Set(source.map((incident) => incident.service_name).filter(Boolean))].sort();
  const teams = [...new Set(source.map((incident) => incident.assigned_team).filter((value): value is string => Boolean(value)))].sort();
  const filtered = useMemo(() => source.filter((incident) => {
    const created = new Date(incident.created_at).getTime();
    const fromTime = from ? new Date(`${from}T00:00:00`).getTime() : Number.NEGATIVE_INFINITY;
    const toTime = to ? new Date(`${to}T23:59:59.999`).getTime() : Number.POSITIVE_INFINITY;
    return (severity === 'ALL' || incident.severity === severity)
      && (status === 'ALL' || incident.status === status)
      && (service === 'ALL' || incident.service_name === service)
      && (team === 'ALL' || incident.assigned_team === team)
      && created >= fromTime
      && created <= toTime;
  }), [source, severity, status, service, team, from, to]);

  const severityData = (['SEV1', 'SEV2', 'SEV3', 'SEV4'] as Severity[])
    .map((key) => ({ name: key, value: filtered.filter((incident) => incident.severity === key).length }))
    .filter((item) => item.value > 0);
  const statusData = (['NEW', 'TRIAGING', 'INVESTIGATING', 'IDENTIFIED', 'MONITORING', 'RESOLVED', 'CLOSED'] as IncidentStatus[])
    .map((key) => ({ name: key.replace('_', ' '), count: filtered.filter((incident) => incident.status === key).length }))
    .filter((item) => item.count > 0);

  function resetFilters() {
    setSeverity('ALL');
    setStatus('ALL');
    setService('ALL');
    setTeam('ALL');
    setFrom('');
    setTo('');
  }

  return (
    <div className="page">
      <PageHeading eyebrow="INCIDENT REPORTING" title="Analytics" description="Explore real incident records. Summary metrics are limited to the latest 500 records returned by the API." action={<button className="button button-secondary" disabled={!filtered.length} onClick={() => downloadCsv(filtered)} type="button"><Download size={15} /> Export filtered CSV</button>} />
      {query.error && <ErrorNotice message={query.error.message} />}
      <section className="panel analytics-filters">
        <div className="filter-toolbar">
          <label className="field"><span>From</span><input aria-label="From date" onChange={(event) => setFrom(event.target.value)} type="date" value={from} /></label>
          <label className="field"><span>To</span><input aria-label="To date" onChange={(event) => setTo(event.target.value)} type="date" value={to} /></label>
          <label className="field"><span>Severity</span><select onChange={(event) => setSeverity(event.target.value as Severity | 'ALL')} value={severity}><option value="ALL">All severities</option>{(['SEV1', 'SEV2', 'SEV3', 'SEV4'] as Severity[]).map((value) => <option key={value}>{value}</option>)}</select></label>
          <label className="field"><span>Status</span><select onChange={(event) => setStatus(event.target.value as IncidentStatus | 'ALL')} value={status}><option value="ALL">All statuses</option>{(['NEW', 'TRIAGING', 'INVESTIGATING', 'IDENTIFIED', 'MONITORING', 'RESOLVED', 'CLOSED'] as IncidentStatus[]).map((value) => <option key={value}>{value}</option>)}</select></label>
          <label className="field"><span>Service</span><select onChange={(event) => setService(event.target.value)} value={service}><option value="ALL">All services</option>{services.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label className="field"><span>Team</span><select onChange={(event) => setTeam(event.target.value)} value={team}><option value="ALL">All teams</option>{teams.map((value) => <option key={value}>{value}</option>)}</select></label>
          <button className="button button-quiet" onClick={resetFilters} type="button"><FilterX size={15} /> Reset</button>
        </div>
        <p className="filter-note">Filters are applied in this browser to the fetched API page; this is not a backend aggregate. {source.length === 500 ? 'The API maximum of 500 records was reached.' : `Fetched ${source.length} records.`}</p>
      </section>

      {query.isPending ? <LoadingState label="Loading incident records" /> : query.error ? null : filtered.length === 0 ? (
        <section className="panel table-empty"><strong>No incidents match these filters</strong><span>Adjust the filters or check the current organization’s incident records.</span></section>
      ) : (
        <>
          <div className="metric-grid analytics-metrics">
            <AnalyticsMetric label="Filtered incidents" value={filtered.length} />
            <AnalyticsMetric label="Open" value={filtered.filter((item) => !['RESOLVED', 'CLOSED'].includes(item.status)).length} />
            <AnalyticsMetric label="SEV1" value={filtered.filter((item) => item.severity === 'SEV1').length} />
            <AnalyticsMetric label="Resolved" value={filtered.filter((item) => item.status === 'RESOLVED').length} />
          </div>
          <div className="dashboard-grid">
            <section className="panel chart-panel"><div className="panel-heading"><div><h2>Severity mix</h2><p>Filtered incident rows</p></div></div><ResponsiveContainer height={260} width="100%"><PieChart><Pie data={severityData} dataKey="value" nameKey="name" innerRadius={62} outerRadius={92} paddingAngle={4} stroke="none">{severityData.map((item) => <Cell fill={palette[item.name as Severity]} key={item.name} />)}</Pie><Tooltip contentStyle={{ background: '#121c2c', border: '1px solid #2a3850', borderRadius: 8 }} /></PieChart></ResponsiveContainer></section>
            <section className="panel chart-panel"><div className="panel-heading"><div><h2>Current status</h2><p>Counts from filtered incident rows</p></div></div><ResponsiveContainer height={260} width="100%"><BarChart data={statusData} margin={{ left: 2, right: 12, top: 16, bottom: 4 }}><CartesianGrid stroke="#202d41" vertical={false} /><XAxis dataKey="name" axisLine={false} tick={{ fill: '#8291aa', fontSize: 9 }} tickLine={false} /><YAxis allowDecimals={false} axisLine={false} tick={{ fill: '#8291aa', fontSize: 10 }} tickLine={false} /><Tooltip contentStyle={{ background: '#121c2c', border: '1px solid #2a3850', borderRadius: 8 }} /><Bar dataKey="count" fill="#8d7cff" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></section>
          </div>
          <section className="panel recent-panel"><div className="panel-heading"><div><h2>Filtered incident records</h2><p>Only data returned by the incident list endpoint</p></div></div><div className="table-scroll"><table className="data-table"><thead><tr><th>INCIDENT</th><th>SEVERITY</th><th>STATUS</th><th>SERVICE</th><th>TEAM</th><th>CREATED</th></tr></thead><tbody>{filtered.map((incident) => <tr key={incident.id}><td>#{incident.incident_number} · {incident.title}</td><td>{incident.severity}</td><td>{incident.status}</td><td>{incident.service_name}</td><td>{incident.assigned_team ?? '—'}</td><td>{new Date(incident.created_at).toLocaleDateString()}</td></tr>)}</tbody></table></div></section>
        </>
      )}
    </div>
  );
}

function AnalyticsMetric({ label, value }: { label: string; value: number }) {
  return <article className="metric-card"><span className="metric-top">{label}</span><strong className="metric-value">{value}</strong><span className="metric-detail">From filtered records</span></article>;
}
