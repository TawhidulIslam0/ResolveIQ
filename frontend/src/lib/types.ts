export type IncidentStatus =
  | 'NEW'
  | 'TRIAGING'
  | 'INVESTIGATING'
  | 'IDENTIFIED'
  | 'MONITORING'
  | 'RESOLVED'
  | 'CLOSED';

export type Severity = 'SEV1' | 'SEV2' | 'SEV3' | 'SEV4';

export type OrganizationRole =
  | 'owner'
  | 'admin'
  | 'incident_manager'
  | 'responder'
  | 'viewer';

export interface TokenPairResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  organization_id: string;
  role: OrganizationRole;
}

export interface Incident {
  id: string;
  incident_number: number;
  title: string;
  description: string;
  status: IncidentStatus;
  severity: Severity;
  priority: number;
  service_name: string;
  source: string;
  assigned_team: string | null;
  assigned_to: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
}

export interface IncidentCreateRequest {
  title: string;
  description?: string;
  severity?: Severity;
  priority?: number;
  service_name?: string;
  source?: string;
  metadata?: Record<string, unknown>;
}

export interface IncidentUpdateRequest {
  title?: string;
  description?: string;
  status?: IncidentStatus;
  severity?: Severity;
  priority?: number;
  assigned_team?: string | null;
  assigned_to?: string | null;
  metadata?: Record<string, unknown>;
}

export interface IncidentAnalysis {
  provider: string;
  mode: string;
  category: string;
  summary: string;
  possible_causes: string[];
  investigation_steps: string[];
  recommended_severity: Severity;
  warning?: string | null;
}

export interface ReadinessResponse {
  status: 'ready' | 'not_ready';
  checks: Record<string, string>;
}

export interface RegisterRequest {
  email: string;
  password: string;
  full_name: string;
  organization_name: string;
  organization_slug: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  organization_slug?: string;
}
