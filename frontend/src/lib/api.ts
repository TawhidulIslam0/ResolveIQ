export type IncidentStatus = 'NEW'|'TRIAGING'|'INVESTIGATING'|'IDENTIFIED'|'MONITORING'|'RESOLVED'|'CLOSED';
export type Severity = 'SEV1'|'SEV2'|'SEV3'|'SEV4';
export interface Incident {
  id: string; incident_number: number; title: string; description: string;
  status: IncidentStatus; severity: Severity; priority: number; service_name: string;
  source: string; assigned_team: string | null; assigned_to: string | null;
  metadata: Record<string, unknown>; created_at: string; updated_at: string; resolved_at: string | null;
}
const API = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } });
  if (!response.ok) throw new Error((await response.text()) || `Request failed (${response.status})`);
  return response.json() as Promise<T>;
}
export const api = {
  incidents: () => request<Incident[]>('/incidents'),
  createIncident: (payload: Partial<Incident> & { title: string; description: string; severity: Severity; priority: number; service_name: string }) => request<Incident>('/incidents', { method: 'POST', body: JSON.stringify(payload) }),
  updateIncident: (id: string, payload: Partial<Incident>) => request<Incident>(`/incidents/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  analyze: (id: string) => request<Record<string, unknown>>(`/incidents/${id}/analyze`, { method: 'POST' }),
};
