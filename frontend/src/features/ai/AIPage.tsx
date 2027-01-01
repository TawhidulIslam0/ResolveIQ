import { useEffect, useState } from 'react';
import { Bot, Sparkles } from 'lucide-react';
import { useAnalyzeIncident, useIncidentList } from '../../lib/incidents';
import { ErrorNotice, LoadingState, PageHeading } from '../../components/feedback';
import { canManageIncidents } from '../../lib/permissions';
import { useAuth } from '../../auth/AuthProvider';

export function AIPage() {
  const { role } = useAuth();
  const incidents = useIncidentList(50, 0);
  const analysis = useAnalyzeIncident();
  const [incidentId, setIncidentId] = useState('');
  const selectedIncident = incidents.data?.find((item) => item.id === incidentId);

  useEffect(() => {
    if (!incidentId && incidents.data?.length) setIncidentId(incidents.data[0].id);
  }, [incidentId, incidents.data]);

  async function analyzeIncident() {
    if (!incidentId) return;
    try {
      await analysis.mutateAsync(incidentId);
    } catch {
      return;
    }
  }

  return (
    <div className="page">
      <PageHeading eyebrow="INCIDENT INTELLIGENCE" title="AI investigation" description="Run the backend's schema-validated analysis for an existing incident." />
      {incidents.error && <ErrorNotice message={incidents.error.message} />}
      <section className="panel ai-page-panel">
        <div className="section-title"><span className="section-icon"><Sparkles size={17} /></span><div><h2>Analyze an incident</h2><p>The API returns the configured provider or a rules-based fallback.</p></div></div>
        {incidents.isPending ? <LoadingState label="Loading incidents" /> : incidents.data?.length ? (
          <div className="ai-picker">
            <label className="field"><span>Incident</span><select onChange={(event) => { setIncidentId(event.target.value); analysis.reset(); }} value={incidentId}>{incidents.data.map((incident) => <option key={incident.id} value={incident.id}>#{incident.incident_number} · {incident.title}</option>)}</select></label>
            <button className="button button-primary" disabled={!canManageIncidents(role) || analysis.isPending} onClick={() => void analyzeIncident()} type="button"><Bot size={16} /> {analysis.isPending ? 'Analyzing…' : 'Run analysis'}</button>
          </div>
        ) : <p className="muted-note">No incident is available in the latest API page.</p>}
        {!canManageIncidents(role) && <p className="muted-note">Analysis requires incident_manager or higher.</p>}
        {analysis.error && <ErrorNotice message={analysis.error.message} />}
        {analysis.data && selectedIncident && (
          <div className="analysis-result analysis-page-result">
            <div className="analysis-result-header"><div><span className="eyebrow">ANALYSIS FOR #{selectedIncident.incident_number}</span><h3>{selectedIncident.title}</h3></div><span className="analysis-mode">{analysis.data.provider} · {analysis.data.mode}</span></div>
            {analysis.data.warning && <div className="notice notice-warning">{analysis.data.warning}</div>}
            <p className="analysis-disclaimer">AI-generated or rules-based hypotheses for human review; not confirmed facts.</p>
            <strong>Summary</strong><p>{analysis.data.summary}</p>
            <div className="analysis-columns"><div><strong>Possible causes</strong><ul>{analysis.data.possible_causes.map((cause) => <li key={cause}>{cause}</li>)}</ul></div><div><strong>Suggested investigation</strong><ol>{analysis.data.investigation_steps.map((step) => <li key={step}>{step}</li>)}</ol></div></div>
            <div className="recommended-severity">Recommended severity <b>{analysis.data.recommended_severity}</b></div>
          </div>
        )}
        <div className="capability-callout"><strong>Not available in the current API</strong><span>Analysis history, confidence, evidence references, similar incidents, logs, remediation recommendations, and postmortem generation.</span></div>
      </section>
    </div>
  );
}
