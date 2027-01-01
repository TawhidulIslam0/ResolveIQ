import { afterEach, describe, expect, it, vi } from 'vitest';
import { setTokenPair } from './authStore';
import { ApiError, api } from './api';
import { incidentCreateSchema, loginSchema, registerSchema } from './forms';
import { canDeleteIncidents, canManageIncidents } from './permissions';

const initialTokens = {
  access_token: 'old-access-token',
  refresh_token: 'old-refresh-token-that-is-long-enough-for-the-backend',
  token_type: 'bearer',
  expires_in: 900,
  organization_id: 'a7b3f1e0-b123-4a56-9cde-123456789abc',
  role: 'owner' as const,
};

const rotatedTokens = {
  ...initialTokens,
  access_token: 'new-access-token',
  refresh_token: 'new-refresh-token-that-is-long-enough-for-the-backend',
};

afterEach(() => {
  setTokenPair(null);
  vi.unstubAllGlobals();
});

describe('API client', () => {
  it('rotates a refresh token after 401 and retries once with the new access token', async () => {
    setTokenPair(initialTokens);
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Access token expired' }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(rotatedTokens), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(api.incidents.list(50, 0)).resolves.toEqual([]);

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[0][1]?.headers).toBeInstanceOf(Headers);
    expect((fetchMock.mock.calls[0][1]?.headers as Headers).get('Authorization')).toBe('Bearer old-access-token');
    expect(fetchMock.mock.calls[1][0]).toContain('/auth/refresh');
    expect((fetchMock.mock.calls[1][1]?.body as string)).toContain(initialTokens.refresh_token);
    expect((fetchMock.mock.calls[2][1]?.headers as Headers).get('Authorization')).toBe('Bearer new-access-token');
  });

  it('preserves backend validation detail as a readable API error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed.',
          details: [{ loc: ['body', 'email'], msg: 'Invalid email', type: 'value_error' }],
        },
      }), { status: 422 }),
    ));

    await expect(api.auth.register({
      email: 'invalid',
      password: 'a-long-enough-password',
      full_name: 'User',
      organization_name: 'Org',
      organization_slug: 'org',
    })).rejects.toMatchObject({ status: 422, message: 'email: Invalid email' });
  });

  it('surfaces the backend authentication error message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'HTTP_401', message: 'Invalid credentials' } }), { status: 401 }),
    ));

    await expect(api.auth.login({ email: 'operator@example.com', password: 'bad-password' }))
      .rejects.toMatchObject({ status: 401, message: 'Invalid credentials' });
  });

  it('logs out with the refresh token directly instead of rotating it on an expired access token', async () => {
    setTokenPair(initialTokens);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ revoked: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await api.auth.logout(initialTokens.refresh_token);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('/auth/logout');
    expect((fetchMock.mock.calls[0][1]?.headers as Headers).has('Authorization')).toBe(false);
    expect(fetchMock.mock.calls[0][1]?.body).toContain(initialTokens.refresh_token);
  });

  it('uses the documented incident creation and analysis routes', async () => {
    setTokenPair(initialTokens);
    const incident = { id: 'incident-id', title: 'Database latency spike' };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(incident), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ provider: 'rules', mode: 'fallback' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await api.incidents.create({ title: incident.title, severity: 'SEV2', priority: 2 });
    await api.incidents.analyze(incident.id);

    expect(fetchMock.mock.calls[0][0]).toContain('/incidents');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST');
    expect(fetchMock.mock.calls[1][0]).toContain('/incidents/incident-id/analysis');
    expect(fetchMock.mock.calls[1][1]?.method).toBe('POST');
  });

  it('uses the documented status, assignment, and resolution operations', async () => {
    setTokenPair(initialTokens);
    const fetchMock = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve(new Response(JSON.stringify({ id: 'incident-id' }), { status: 200 })),
    );
    vi.stubGlobal('fetch', fetchMock);
    await api.incidents.setStatus('incident-id', 'INVESTIGATING');
    await api.incidents.assign('incident-id', { assigned_team: 'Platform', assigned_to: 'operator@example.com' });
    await api.incidents.resolve('incident-id');

    expect(fetchMock.mock.calls[0][0]).toContain('/incidents/incident-id/status');
    expect(fetchMock.mock.calls[0][1]?.method).toBe('PATCH');
    expect(fetchMock.mock.calls[1][0]).toContain('/incidents/incident-id/assign');
    expect(fetchMock.mock.calls[1][1]?.method).toBe('PUT');
    expect(fetchMock.mock.calls[2][0]).toContain('/incidents/incident-id/resolve');
    expect(fetchMock.mock.calls[2][1]?.method).toBe('POST');
  });
});

describe('form contracts and role checks', () => {
  it('requires backend-compatible registration fields and a 12-character password', () => {
    const base = {
      email: 'operator@example.com',
      password: 'twelve-characters',
      full_name: 'Operator',
      organization_name: 'Example Org',
      organization_slug: 'example-org',
    };
    expect(registerSchema.safeParse(base).success).toBe(true);
    expect(registerSchema.safeParse({ ...base, password: 'short' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, organization_slug: 'Example Org' }).success).toBe(false);
  });

  it('validates incident fields and priority against the API schema', () => {
    const payload = { title: 'Payment API errors', description: '', severity: 'SEV2', priority: 2, service_name: 'Payments' };
    expect(incidentCreateSchema.safeParse(payload).success).toBe(true);
    expect(incidentCreateSchema.safeParse({ ...payload, title: 'Bad', priority: 6 }).success).toBe(false);
  });

  it('allows the optional login organization slug to be blank but not a malformed email', () => {
    expect(loginSchema.parse({ email: 'operator@example.com', password: 'x', organization_slug: '' }).organization_slug).toBeUndefined();
    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'x' }).success).toBe(false);
  });

  it('aligns incident mutation controls to backend role thresholds', () => {
    expect(canManageIncidents('viewer')).toBe(false);
    expect(canManageIncidents('responder')).toBe(false);
    expect(canManageIncidents('incident_manager')).toBe(true);
    expect(canDeleteIncidents('incident_manager')).toBe(false);
    expect(canDeleteIncidents('admin')).toBe(true);
    expect(canDeleteIncidents('owner')).toBe(true);
  });
});
