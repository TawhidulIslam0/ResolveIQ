import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRightLeft, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { ErrorNotice, PageHeading } from '../../components/feedback';
import { organizationIdSchema } from '../../lib/forms';

export function ProfilePage() {
  const { profile, role, organizationId, switchOrganization, logout, revokeAllSessions } = useAuth();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const form = useForm<{ organization_id: string }>({
    resolver: zodResolver(organizationIdSchema),
    defaultValues: { organization_id: '' },
  });

  async function changeOrganization(values: { organization_id: string }) {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await switchOrganization(values.organization_id);
      setMessage('Organization session changed.');
      form.reset();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not switch organization.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout(revokeAll: boolean) {
    setError('');
    setBusy(true);
    try {
      if (revokeAll) await revokeAllSessions();
      else await logout();
      navigate('/login', { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not end the session.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHeading eyebrow="ACCOUNT" title="Profile & security" description="Review the identity and access scope returned by your current session." />
      {error && <ErrorNotice message={error} />}
      {message && <div className="notice notice-success" role="status">{message}</div>}

      <section className="panel profile-panel">
        <div className="section-title"><span className="section-icon"><ShieldCheck size={17} /></span><div><h2>Session identity</h2><p>Profile fields are limited to what the current auth API returns.</p></div></div>
        <div className="profile-facts">
          <Fact label="Email" value={profile?.email ?? 'Not returned by the backend'} />
          <Fact label="Full name" value={profile?.fullName ?? 'Not returned by login endpoint'} />
          <Fact label="Organization" value={profile?.organizationName ?? 'Current organization'} />
          <Fact label="Organization ID" value={organizationId ?? '—'} />
          <Fact label="Role" value={role?.replace('_', ' ') ?? '—'} />
          <Fact label="Token storage" value="In memory only; reload requires sign-in" />
        </div>
      </section>

      <section className="panel profile-panel">
        <div className="section-title"><span className="section-icon"><ArrowRightLeft size={17} /></span><div><h2>Switch organization</h2><p>Membership discovery is not available, so enter an organization ID you already know.</p></div></div>
        <form className="inline-form" onSubmit={form.handleSubmit(changeOrganization)}>
          <label className="field" htmlFor="organization-id">
            <span>Organization UUID</span>
            <input id="organization-id" autoComplete="off" placeholder="00000000-0000-0000-0000-000000000000" {...form.register('organization_id')} />
            {form.formState.errors.organization_id && <small className="field-error">{form.formState.errors.organization_id.message}</small>}
          </label>
          <button className="button button-secondary" disabled={busy} type="submit">Switch</button>
        </form>
        <p className="muted-note">The server verifies membership and issues a new token pair; unavailable or unauthorized IDs are rejected.</p>
      </section>

      <section className="panel profile-panel danger-panel">
        <div className="section-title"><span className="section-icon danger"><ShieldAlert size={17} /></span><div><h2>Session security</h2><p>Sign out here or revoke every active session for this user.</p></div></div>
        <div className="profile-actions">
          <button className="button button-secondary" disabled={busy} onClick={() => void handleLogout(false)} type="button"><LogOut size={15} /> Sign out</button>
          <button className="button button-danger" disabled={busy} onClick={() => void handleLogout(true)} type="button">Revoke all sessions</button>
        </div>
        <p className="muted-note">Revoke all also invalidates the access token version on the backend.</p>
      </section>

      <p className="doc-reference">Profile editing and organization membership lists need additional backend endpoints. See <Link to="/integrations">the API capability notes</Link>.</p>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return <div className="fact"><span>{label}</span><strong>{value}</strong></div>;
}
