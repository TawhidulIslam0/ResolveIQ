import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthProvider';
import { getTokenPair, setTokenPair } from '../lib/authStore';

const tokens = {
  access_token: 'access-token',
  refresh_token: 'refresh-token-that-is-long-enough-to-use',
  token_type: 'bearer',
  expires_in: 900,
  organization_id: 'a7b3f1e0-b123-4a56-9cde-123456789abc',
  role: 'incident_manager' as const,
};

function AuthHarness() {
  const { isAuthenticated, role, login, logout } = useAuth();
  return (
    <div>
      <p>{isAuthenticated ? `Signed in · ${role}` : 'Signed out'}</p>
      <button onClick={() => void login('operator@example.com', 'strong-password')} type="button">Sign in</button>
      <button onClick={() => void logout()} type="button">Sign out</button>
    </div>
  );
}

afterEach(() => {
  setTokenPair(null);
  vi.unstubAllGlobals();
});

describe('AuthProvider', () => {
  it('creates an in-memory authenticated session and clears it on logout', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(tokens), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ revoked: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AuthProvider><AuthHarness /></AuthProvider>);

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Signed in · incident_manager')).toBeTruthy();
    expect(getTokenPair()?.access_token).toBe('access-token');
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(screen.getByText('Signed out')).toBeTruthy());
    expect(getTokenPair()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toContain('/auth/logout');
  });
});
