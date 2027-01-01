import { ArrowLeft, LockKeyhole } from 'lucide-react';
import { Link } from 'react-router-dom';

export function PasswordResetUnavailable() {
  return (
    <div className="auth-page">
      <main className="auth-main">
        <div className="auth-form-wrap unavailable-auth">
          <span className="capability-icon"><LockKeyhole size={21} /></span>
          <div className="eyebrow">ACCOUNT RECOVERY</div>
          <h2>Password reset is not available yet</h2>
          <p className="auth-intro">
            The backend does not currently provide reset-token or email-delivery endpoints.
            No recovery request was submitted.
          </p>
          <Link className="button button-secondary" to="/login"><ArrowLeft size={16} /> Back to sign in</Link>
        </div>
      </main>
    </div>
  );
}
