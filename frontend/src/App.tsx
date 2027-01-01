import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './auth/AuthProvider';
import { AppShell } from './app/AppShell';
import { LoadingState } from './components/feedback';

const AuthPage = lazy(() => import('./features/auth/AuthPage').then((module) => ({ default: module.AuthPage })));
const PasswordResetUnavailable = lazy(() => import('./features/auth/PasswordResetUnavailable').then((module) => ({ default: module.PasswordResetUnavailable })));
const AIPage = lazy(() => import('./features/ai/AIPage').then((module) => ({ default: module.AIPage })));
const AnalyticsPage = lazy(() => import('./features/analytics/AnalyticsPage').then((module) => ({ default: module.AnalyticsPage })));
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const IncidentDetailPage = lazy(() => import('./features/incidents/IncidentDetailPage').then((module) => ({ default: module.IncidentDetailPage })));
const IncidentListPage = lazy(() => import('./features/incidents/IncidentListPage').then((module) => ({ default: module.IncidentListPage })));
const ProfilePage = lazy(() => import('./features/profile/ProfilePage').then((module) => ({ default: module.ProfilePage })));
const CapabilityPage = lazy(() => import('./features/unsupported/CapabilityPage').then((module) => ({ default: module.CapabilityPage })));

function ProtectedRoutes() {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) return <Navigate replace state={{ from: location }} to="/login" />;
  return <Outlet />;
}

function PublicOnly() {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate replace to="/" /> : <Outlet />;
}

function NotFound() {
  return <main className="not-found"><div className="eyebrow">404 · NOT FOUND</div><h1>This route does not exist.</h1><a className="button button-primary" href="/">Return to ResolveIQ</a></main>;
}

export default function App() {
  return (
    <Suspense fallback={<div className="page-loading"><LoadingState label="Loading ResolveIQ" /></div>}>
      <Routes>
        <Route element={<PublicOnly />}>
          <Route element={<AuthPage mode="login" />} path="/login" />
          <Route element={<AuthPage mode="register" />} path="/register" />
        </Route>
        <Route element={<PasswordResetUnavailable />} path="/forgot-password" />
        <Route element={<PasswordResetUnavailable />} path="/reset-password" />
        <Route element={<ProtectedRoutes />}>
          <Route element={<AppShell />}>
            <Route element={<DashboardPage />} index />
            <Route element={<IncidentListPage />} path="incidents" />
            <Route element={<IncidentDetailPage />} path="incidents/:id" />
            <Route element={<ProfilePage />} path="profile" />
            <Route element={<AIPage />} path="ai" />
            <Route element={<AnalyticsPage />} path="analytics" />
            <Route element={<CapabilityPage />} path=":feature" />
          </Route>
        </Route>
        <Route element={<NotFound />} path="*" />
      </Routes>
    </Suspense>
  );
}
