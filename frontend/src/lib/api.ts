import { getTokenPair, setTokenPair } from './authStore';
import type {
  Incident,
  IncidentAnalysis,
  IncidentCreateRequest,
  IncidentStatus,
  IncidentUpdateRequest,
  LoginRequest,
  ReadinessResponse,
  RegisterRequest,
  TokenPairResponse,
} from './types';

const API_BASE = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000/api/v1').replace(/\/+$/, '');
const API_ORIGIN = API_BASE.replace(/\/api\/v1$/, '');

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detail?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let refreshRequest: Promise<TokenPairResponse> | null = null;

function isPublicAuthPath(path: string): boolean {
  return ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'].some((item) => path.startsWith(item));
}

function validationMessage(detail: unknown): string | undefined {
  if (typeof detail === 'string') return detail;
  if (!Array.isArray(detail)) return undefined;
  const messages = detail
    .map((item) => {
      if (!item || typeof item !== 'object') return '';
      const error = item as { loc?: unknown[]; msg?: unknown };
      const location = Array.isArray(error.loc) ? error.loc.slice(1).join('.') : '';
      return typeof error.msg === 'string'
        ? `${location ? `${location}: ` : ''}${error.msg}`
        : '';
    })
    .filter(Boolean);
  return messages.length ? messages.join('; ') : undefined;
}

async function decodeResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const rawBody = await response.text();
  let body: unknown = rawBody;
  if (rawBody) {
    try {
      body = JSON.parse(rawBody) as unknown;
    } catch {
      body = rawBody;
    }
  }

  if (!response.ok) {
    const errorBody = body && typeof body === 'object'
      ? body as { detail?: unknown; error?: { message?: unknown; details?: unknown } }
      : undefined;
    const detail = errorBody?.error?.details ?? errorBody?.detail;
    const envelopeMessage = typeof errorBody?.error?.message === 'string'
      ? errorBody.error.message
      : undefined;
    const message = validationMessage(detail) ?? validationMessage(errorBody?.detail) ?? envelopeMessage ?? `Request failed (${response.status})`;
    throw new ApiError(message, response.status, detail);
  }
  return body as T;
}

async function rotateRefreshToken(): Promise<TokenPairResponse> {
  const refreshToken = getTokenPair()?.refresh_token;
  if (!refreshToken) throw new ApiError('Your session has expired. Sign in again.', 401);

  const response = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  const nextTokens = await decodeResponse<TokenPairResponse>(response);
  setTokenPair(nextTokens);
  return nextTokens;
}

function signalSessionExpired(): void {
  setTokenPair(null);
  window.dispatchEvent(new CustomEvent('resolveiq:auth-expired'));
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  retryAfterRefresh = true,
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  const tokens = getTokenPair();
  if (tokens && !isPublicAuthPath(path)) headers.set('Authorization', `Bearer ${tokens.access_token}`);

  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (
    response.status === 401 &&
    retryAfterRefresh &&
    tokens &&
    !isPublicAuthPath(path)
  ) {
    try {
      refreshRequest ??= rotateRefreshToken().finally(() => {
        refreshRequest = null;
      });
      await refreshRequest;
      return request<T>(path, init, false);
    } catch (error) {
      signalSessionExpired();
      if (error instanceof ApiError) throw error;
      throw new ApiError('Your session could not be refreshed. Sign in again.', 401);
    }
  }
  return decodeResponse<T>(response);
}

export const api = {
  auth: {
    login: (payload: LoginRequest) =>
      request<TokenPairResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    register: (payload: RegisterRequest) =>
      request<TokenPairResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    logout: (refreshToken: string) =>
      request<{ revoked: boolean }>('/auth/logout', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: refreshToken }),
      }),
    revokeAll: () => request<{ revoked: boolean }>('/auth/revoke-all', { method: 'POST' }),
    switchOrganization: (organizationId: string) =>
      request<TokenPairResponse>('/auth/switch-org', {
        method: 'POST',
        body: JSON.stringify({ organization_id: organizationId }),
      }),
  },
  incidents: {
    list: (limit = 50, offset = 0) =>
      request<Incident[]>(`/incidents?limit=${limit}&offset=${offset}`),
    get: (id: string) => request<Incident>(`/incidents/${encodeURIComponent(id)}`),
    create: (payload: IncidentCreateRequest) =>
      request<Incident>('/incidents', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: IncidentUpdateRequest) =>
      request<Incident>(`/incidents/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    setStatus: (id: string, status: IncidentStatus) =>
      request<Incident>(`/incidents/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    assign: (id: string, payload: { assigned_team: string | null; assigned_to: string | null }) =>
      request<Incident>(`/incidents/${encodeURIComponent(id)}/assign`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      }),
    resolve: (id: string) =>
      request<Incident>(`/incidents/${encodeURIComponent(id)}/resolve`, { method: 'POST' }),
    analyze: (id: string) =>
      request<IncidentAnalysis>(`/incidents/${encodeURIComponent(id)}/analysis`, {
        method: 'POST',
      }),
    delete: (id: string) =>
      request<void>(`/incidents/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },
  health: {
    readiness: async (): Promise<ReadinessResponse> => {
      const response = await fetch(`${API_ORIGIN}/readyz`, {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok && response.status !== 503) {
        throw new ApiError(`Readiness request failed (${response.status})`, response.status);
      }
      return (await response.json()) as ReadinessResponse;
    },
  },
};

export type {
  Incident,
  IncidentAnalysis,
  IncidentCreateRequest,
  IncidentStatus,
  IncidentUpdateRequest,
  LoginRequest,
  OrganizationRole,
  ReadinessResponse,
  RegisterRequest,
  Severity,
  TokenPairResponse,
} from './types';
