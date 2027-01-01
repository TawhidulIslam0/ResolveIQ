import { zodResolver } from '@hookform/resolvers/zod';
import { Activity, ArrowRight, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm, type UseFormRegisterReturn } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { ErrorNotice } from '../../components/feedback';
import {
  loginSchema,
  registerSchema,
  type LoginFormInput,
  type LoginFormValues,
  type RegisterFormValues,
} from '../../lib/forms';

interface LoginLocation {
  from?: { pathname?: string };
}

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register';
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const loginForm = useForm<LoginFormInput, unknown, LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', organization_slug: '' },
  });
  const registerForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      email: '',
      password: '',
      full_name: '',
      organization_name: '',
      organization_slug: '',
    },
  });

  async function submitLogin(values: LoginFormValues) {
    setError('');
    setSubmitting(true);
    try {
      await login(values.email, values.password, values.organization_slug);
      const destination = (location.state as LoginLocation | null)?.from?.pathname ?? '/';
      navigate(destination, { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitRegistration(values: RegisterFormValues) {
    setError('');
    setSubmitting(true);
    try {
      await register(values);
      navigate('/', { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Account creation failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <section className="auth-aside">
        <Link className="brand auth-brand" to="/">
          <span className="brand-mark"><Activity size={19} /></span>
          <span className="brand-name">resolve<span>iq</span></span>
        </Link>
        <div className="auth-aside-content">
          <div className="auth-orbit"><Activity size={34} /></div>
          <p className="eyebrow">INCIDENT OPERATIONS</p>
          <h1>Clarity when reliability matters.</h1>
          <p>Coordinate response, understand impact, and move incidents forward with your team.</p>
          <div className="auth-assurance"><ShieldCheck size={16} /> Tenant-scoped access controls</div>
        </div>
        <span className="auth-aside-foot">ResolveIQ · Built for reliable operations</span>
      </section>

      <main className="auth-main">
        <div className="auth-form-wrap">
          <div className="auth-mobile-brand">
            <span className="brand-mark"><Activity size={18} /></span>
            <span className="brand-name">resolve<span>iq</span></span>
          </div>
          <div className="eyebrow">{isRegister ? 'CREATE WORKSPACE' : 'WELCOME BACK'}</div>
          <h2>{isRegister ? 'Create your account' : 'Sign in to ResolveIQ'}</h2>
          <p className="auth-intro">
            {isRegister
              ? 'Set up your user and organization to get started.'
              : 'Use your account credentials to access your organization.'}
          </p>
          {error && <ErrorNotice message={error} />}

          {isRegister ? (
            <form className="form-stack" onSubmit={registerForm.handleSubmit(submitRegistration)}>
              <Field
                autoComplete="name"
                error={registerForm.formState.errors.full_name?.message}
                label="Full name"
                registration={registerForm.register('full_name')}
              />
              <Field
                autoComplete="email"
                error={registerForm.formState.errors.email?.message}
                label="Work email"
                registration={registerForm.register('email')}
                type="email"
              />
              <Field
                autoComplete="organization"
                error={registerForm.formState.errors.organization_name?.message}
                label="Organization name"
                registration={registerForm.register('organization_name')}
              />
              <Field
                autoComplete="off"
                error={registerForm.formState.errors.organization_slug?.message}
                label="Organization URL slug"
                hint="Lowercase letters, numbers, and hyphens."
                registration={registerForm.register('organization_slug')}
              />
              <Field
                autoComplete="new-password"
                error={registerForm.formState.errors.password?.message}
                label="Password"
                hint="At least 12 characters."
                registration={registerForm.register('password')}
                type="password"
              />
              <button className="button button-primary auth-submit" disabled={submitting} type="submit">
                {submitting ? 'Creating account…' : 'Create account'} <ArrowRight size={16} />
              </button>
            </form>
          ) : (
            <form className="form-stack" onSubmit={loginForm.handleSubmit(submitLogin)}>
              <Field
                autoComplete="email"
                error={loginForm.formState.errors.email?.message}
                label="Email"
                registration={loginForm.register('email')}
                type="email"
              />
              <Field
                autoComplete="current-password"
                error={loginForm.formState.errors.password?.message}
                label="Password"
                registration={loginForm.register('password')}
                type="password"
              />
              <Field
                autoComplete="organization"
                error={loginForm.formState.errors.organization_slug?.message}
                label="Organization slug"
                hint="Optional when your account has one organization."
                registration={loginForm.register('organization_slug')}
              />
              <div className="auth-inline-link"><Link to="/forgot-password">Forgot password?</Link></div>
              <button className="button button-primary auth-submit" disabled={submitting} type="submit">
                {submitting ? 'Signing in…' : 'Sign in'} <ArrowRight size={16} />
              </button>
            </form>
          )}
          <p className="auth-switch">
            {isRegister ? 'Already have an account?' : 'New to ResolveIQ?'}{' '}
            <Link to={isRegister ? '/login' : '/register'}>
              {isRegister ? 'Sign in' : 'Create an account'}
            </Link>
          </p>
          <p className="auth-token-note">Session tokens remain in memory and are cleared when this tab closes.</p>
        </div>
      </main>
    </div>
  );
}

function Field({
  label,
  registration,
  error,
  hint,
  type = 'text',
  autoComplete,
}: {
  label: string;
  registration: UseFormRegisterReturn;
  error?: string;
  hint?: string;
  type?: string;
  autoComplete?: string;
}) {
  const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <input
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        id={id}
        type={type}
        {...registration}
      />
      {error && <small className="field-error" id={`${id}-error`}>{error}</small>}
      {!error && hint && <small className="field-hint" id={`${id}-hint`}>{hint}</small>}
    </label>
  );
}
