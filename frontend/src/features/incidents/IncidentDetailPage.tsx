import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Bot, Check, Clock3, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { ErrorNotice, LoadingState } from '../../components/feedback';
import {
  assignmentSchema,
  incidentEditSchema,
  type AssignmentFormValues,
  type IncidentEditFormInput,
  type IncidentEditFormValues,
} from '../../lib/forms';
import {
  useAnalyzeIncident,
  useAssignIncident,
  useChangeIncidentStatus,
  useDeleteIncident,
  useIncident,
  useResolveIncident,
  useUpdateIncident,
} from '../../lib/incidents';
import { canDeleteIncidents, canManageIncidents } from '../../lib/permissions';
import type { IncidentStatus } from '../../lib/types';

const incidentStatuses: IncidentStatus[] = ['NEW', 'TRIAGING', 'INVESTIGATING', 'IDENTIFIED', 'MONITORING', 'RESOLVED', 'CLOSED'];

export function IncidentDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { role } = useAuth();
  const incidentQuery = useIncident(id);
  const update = useUpdateIncident(id);
  const assign = useAssignIncident(id);
  const changeStatus = useChangeIncidentStatus(id);
  const resolve = useResolveIncident(id);
  const analyze = useAnalyzeIncident();
  const remove = useDeleteIncident();
  const editable = canManageIncidents(role);
  const deletable = canDeleteIncidents(role);
  const editForm = useForm<IncidentEditFormInput, unknown, IncidentEditFormValues>({
    resolver: zodResolver(incidentEditSchema),
    defaultValues: { title: '', description: '', severity: 'SEV3', priority: 3 },
  });
  const assignmentForm = useForm<AssignmentFormValues>({
    resolver: zodResolver(assignmentSchema),
    defaultValues: { assigned_team: '', assigned_to: '' },
  });
  const incident = incidentQuery.data;

  useEffect(() => {
    if (!incident) return;
    editForm.reset({
      title: incident.title,
      description: incident.description,
      severity: incident.severity,
      priority: incident.priority,
    });
    assignmentForm.reset({
      assigned_team: incident.assigned_team ?? '',
      assigned_to: incident.assigned_to ?? '',
    });
  }, [incident, editForm, assignmentForm]);

  if (incidentQuery.isPending) return <div className="page"><LoadingState label="Loading incident details" /></div>;
  if (incidentQuery.error) {
    return <div className="page"><Link className="back-link" to="/incidents"><ArrowLeft size={15} /> Incidents</Link><ErrorNotice message={incidentQuery.error.message} /><div className="panel inline-error"><strong>Incident details are unavailable.</strong><button className="button button-secondary" onClick={() => void incidentQuery.refetch()} type="button">Retry</button></div></div>;
  }
  if (!incident) return <div className="page"><ErrorNotice message="The API returned no incident for this ID." /></div>;

  const actionError = update.error ?? assign.error ?? changeStatus.error ?? resolve.error ?? analyze.error ?? remove.error;

  async function saveIncident(values: IncidentEditFormValues) {
    try {
      await update.mutateAsync(values);
    } catch {
      return;
    }
  }

  async function saveAssignment(values: AssignmentFormValues) {
    try {
      await assign.mutateAsync({
        assigned_team: values.assigned_team.trim() || null,
        assigned_to: values.assigned_to.trim() || null,
      });
    } catch {
      return;
    }
  }

  async function selectStatus(nextStatus: IncidentStatus) {
    if (nextStatus === incidentQuery.data?.status) return;
    if ((nextStatus === 'NEW' || nextStatus === 'CLOSED') && !window.confirm(`Change this incident to ${nextStatus}?`)) return;
    try {
      await changeStatus.mutateAsync(nextStatus);
    } catch {
      return;
    }
  }

  async function resolveIncident() {
    if (!window.confirm('Resolve this incident?')) return;
    try {
      await resolve.mutateAsync();
    } catch {
      return;
    }
  }

  async function deleteIncident() {
    if (!window.confirm('Delete this incident permanently? This action cannot be undone.')) return;
    try {
      await remove.mutateAsync(id);
      navigate('/incidents', { replace: true });
    } catch {
      return;
    }
  }

  async function runAnalysis() {
    try {
      await analyze.mutateAsync(id);
    } catch {
      return;
    }
  }

  return (
    <div className="page">
      <Link className="back-link" to="/incidents"><ArrowLeft size={15} /> All incidents</Link>
      {actionError && <ErrorNotice message={actionError.message} />}
      {!editable && <div className="notice notice-info"><ShieldAlert size={16} /> Your {role ?? 'member'} role is read-only for incident changes.</div>}

      <section className="panel detail-hero">
        <div className="detail-eyebrow">INCIDENT #{incident.incident_number} <span>·</span> {incident.source}</div>
        <div className="detail-title-row"><div><h1>{incident.title}</h1><p>{incident.description || 'No description was provided.'}</p></div><span className={`severity-badge large ${incident.severity.toLowerCase()}`}><i />{incident.severity}</span></div>
        <div className="detail-meta">
          <span className={`status-badge ${incident.status.toLowerCase()}`}>{incident.status.replace('_', ' ')}</span>
          <span><Clock3 size={14} /> Created {new Date(incident.created_at).toLocaleString()}</span>
          <span>Priority P{incident.priority}</span>
          <span>Service · {incident.service_name}</span>
        </div>
        {editable && (
          <div className="detail-actions">
            <label className="status-control"><span>Set status</span><select disabled={changeStatus.isPending} onChange={(event) => void selectStatus(event.target.value as IncidentStatus)} value={incident.status}>{incidentStatuses.map((status) => <option key={status} value={status}>{status.replace('_', ' ')}</option>)}</select></label>
            {incident.status !== 'RESOLVED' && <button className="button button-primary" disabled={resolve.isPending} onClick={() => void resolveIncident()} type="button"><Check size={15} /> {resolve.isPending ? 'Resolving…' : 'Resolve incident'}</button>}
            {(incident.status === 'RESOLVED' || incident.status === 'CLOSED') && <button className="button button-secondary" disabled={changeStatus.isPending} onClick={() => void selectStatus('NEW')} type="button"><RefreshCw size={15} /> Reopen</button>}
            {deletable && <button aria-label="Delete incident" className="button button-danger" onClick={() => void deleteIncident()} type="button"><Trash2 size={15} /> Delete</button>}
          </div>
        )}
      </section>

      <div className="detail-columns">
        <div className="detail-main-column">
          <section className="panel form-panel">
            <div className="panel-heading"><div><h2>Incident details</h2><p>Editable fields are saved to the incident API.</p></div></div>
            <form className="form-stack" onSubmit={editForm.handleSubmit(saveIncident)}>
              <label className="field"><span>Title</span><input disabled={!editable} {...editForm.register('title')} />{editForm.formState.errors.title && <small className="field-error">{editForm.formState.errors.title.message}</small>}</label>
              <label className="field"><span>Description</span><textarea disabled={!editable} rows={5} {...editForm.register('description')} /></label>
              <div className="form-row">
                <label className="field"><span>Severity</span><select disabled={!editable} {...editForm.register('severity')}><option>SEV1</option><option>SEV2</option><option>SEV3</option><option>SEV4</option></select></label>
                <label className="field"><span>Priority</span><select disabled={!editable} {...editForm.register('priority')}><option value={1}>P1</option><option value={2}>P2</option><option value={3}>P3</option><option value={4}>P4</option><option value={5}>P5</option></select></label>
              </div>
              {editable && <button className="button button-secondary align-start" disabled={update.isPending} type="submit">{update.isPending ? 'Saving…' : 'Save incident'}</button>}
            </form>
          </section>

          <section className="panel form-panel">
            <div className="panel-heading"><div><h2>Assignment</h2><p>Assignments are stored as labels; the backend has no team/member directory yet.</p></div></div>
            <form className="form-stack" onSubmit={assignmentForm.handleSubmit(saveAssignment)}>
              <div className="form-row">
                <label className="field"><span>Assigned team</span><input disabled={!editable} maxLength={120} {...assignmentForm.register('assigned_team')} /></label>
                <label className="field"><span>Assigned responder</span><input disabled={!editable} maxLength={255} {...assignmentForm.register('assigned_to')} /></label>
              </div>
              {editable && <button className="button button-secondary align-start" disabled={assign.isPending} type="submit">{assign.isPending ? 'Saving…' : 'Save assignment'}</button>}
            </form>
          </section>
        </div>

        <aside className="detail-side-column">
          <section className="panel analysis-panel">
            <div className="section-title"><span className="section-icon"><Bot size={17} /></span><div><h2>Incident analysis</h2><p>Provider result or explicit rules fallback</p></div></div>
            <p className="analysis-disclaimer">Possible causes are hypotheses, not confirmed root causes.</p>
            {analyze.data ? (
              <div className="analysis-result">
                <div className="analysis-meta"><span>{analyze.data.provider}</span><span>{analyze.data.mode}</span><span>{analyze.data.category}</span></div>
                {analyze.data.warning && <div className="notice notice-warning">{analyze.data.warning}</div>}
                <strong>Summary</strong><p>{analyze.data.summary}</p>
                <strong>Possible causes</strong><ul>{analyze.data.possible_causes.map((cause, index) => <li key={`${index}-${cause}`}>{cause}</li>)}</ul>
                <strong>Suggested investigation</strong><ol>{analyze.data.investigation_steps.map((step, index) => <li key={`${index}-${step}`}>{step}</li>)}</ol>
                <div className="recommended-severity">Recommended severity <b>{analyze.data.recommended_severity}</b></div>
              </div>
            ) : <div className="analysis-empty"><Bot size={20} /><span>No analysis requested for this incident.</span></div>}
            {editable && <button className="button button-secondary full-width" disabled={analyze.isPending} onClick={() => void runAnalysis()} type="button">{analyze.isPending ? 'Analyzing…' : analyze.data ? 'Run analysis again' : 'Analyze incident'}</button>}
          </section>

          <section className="panel activity-placeholder">
            <div className="panel-heading"><div><h2>Activity & related work</h2><p>Not included in current backend API</p></div></div>
            <ul className="missing-list"><li>Timeline and comments</li><li>Related alerts</li><li>Tasks and postmortem</li></ul>
            <Link className="text-link" to="/integrations">View required API contracts <ArrowLeft size={14} /></Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
