import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthPage } from './AuthPage';

const { loginMock, registerMock } = vi.hoisted(() => ({
  loginMock: vi.fn(),
  registerMock: vi.fn(),
}));

vi.mock('../../auth/AuthProvider', () => ({
  useAuth: () => ({ login: loginMock, register: registerMock }),
}));

describe('registration form', () => {
  beforeEach(() => {
    loginMock.mockReset();
    registerMock.mockReset().mockResolvedValue(undefined);
  });

  it('blocks invalid registration before calling the auth API', async () => {
    render(<MemoryRouter><AuthPage mode="register" /></MemoryRouter>);
    await userEvent.setup().click(screen.getByRole('button', { name: /create account/i }));
    expect(await screen.findByText(/invalid email/i)).toBeInTheDocument();
    expect(registerMock).not.toHaveBeenCalled();
  });

  it('submits values matching the backend registration schema', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><AuthPage mode="register" /></MemoryRouter>);
    await user.type(screen.getByLabelText('Full name'), 'Rae Operator');
    await user.type(screen.getByLabelText('Work email'), 'rae@example.com');
    await user.type(screen.getByLabelText('Organization name'), 'Northstar Ops');
    await user.type(screen.getByLabelText(/Organization URL slug/i), 'northstar-ops');
    await user.type(screen.getByLabelText(/Password/), 'strong-password-123');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    await waitFor(() => expect(registerMock).toHaveBeenCalledWith({
      email: 'rae@example.com',
      password: 'strong-password-123',
      full_name: 'Rae Operator',
      organization_name: 'Northstar Ops',
      organization_slug: 'northstar-ops',
    }));
  });
});
