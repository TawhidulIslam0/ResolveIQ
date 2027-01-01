import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Boxes,
  BrainCircuit,
  ChevronDown,
  Command,
  FileClock,
  GitBranch,
  Headset,
  LayoutDashboard,
  LifeBuoy,
  Menu,
  Moon,
  Network,
  Search,
  Settings,
  Shield,
  Sun,
  Users,
  Workflow,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuth } from '../auth/AuthProvider';

interface NavigationItem {
  label: string;
  path: string;
  icon: LucideIcon;
}

const navigation: { label: string; items: NavigationItem[] }[] = [
  {
    label: 'Operations',
    items: [
      { label: 'Overview', path: '/', icon: LayoutDashboard },
      { label: 'Incidents', path: '/incidents', icon: AlertTriangle },
      { label: 'Alerts', path: '/alerts', icon: Bell },
      { label: 'Services', path: '/services', icon: Network },
      { label: 'Teams', path: '/teams', icon: Users },
      { label: 'On-call', path: '/on-call', icon: Headset },
      { label: 'SLA management', path: '/sla', icon: Shield },
      { label: 'Workflows', path: '/workflows', icon: Workflow },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { label: 'AI investigation', path: '/ai', icon: BrainCircuit },
      { label: 'Knowledge base', path: '/knowledge', icon: BookOpen },
      { label: 'Analytics', path: '/analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Integrations', path: '/integrations', icon: Boxes },
      { label: 'Notifications', path: '/notifications', icon: Activity },
      { label: 'Audit logs', path: '/audit-logs', icon: FileClock },
    ],
  },
];

export function AppShell() {
  const { profile, organizationId, role } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    localStorage.getItem('resolveiq-theme') === 'light' ? 'light' : 'dark',
  );
  const [search, setSearch] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const readiness = useQuery({
    queryKey: ['readiness'],
    queryFn: api.health.readiness,
    refetchInterval: 30_000,
    retry: 1,
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('resolveiq-theme', theme);
  }, [theme]);

  useEffect(() => setMobileOpen(false), [location.pathname]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate(`/incidents${search.trim() ? `?q=${encodeURIComponent(search.trim())}` : ''}`);
  }

  const displayName = profile?.fullName ?? profile?.email ?? 'Signed-in user';
  const initials = displayName
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  const readinessLabel = readiness.isError
    ? 'API unreachable'
    : readiness.data?.status === 'ready'
      ? 'Dependencies ready'
      : readiness.data?.status === 'not_ready'
        ? 'Dependency issue'
        : 'Checking API';

  return (
    <div className={`app-shell${collapsed ? ' is-collapsed' : ''}`}>
      {mobileOpen && (
        <button
          aria-label="Close navigation"
          className="mobile-scrim"
          onClick={() => setMobileOpen(false)}
          type="button"
        />
      )}
      <aside className={`sidebar${mobileOpen ? ' mobile-open' : ''}`}>
        <Link aria-label="ResolveIQ home" className="brand" to="/">
          <span className="brand-mark"><Activity size={19} /></span>
          <span className="brand-name">resolve<span>iq</span></span>
          <span className="brand-tag">OPS</span>
        </Link>

        <div className="workspace-card">
          <div className="workspace-avatar">{profile?.organizationName?.[0]?.toUpperCase() ?? 'O'}</div>
          <div className="workspace-copy">
            <strong>{profile?.organizationName ?? 'Current organization'}</strong>
            <span>{organizationId ? `ID ${organizationId.slice(0, 8)}…` : 'Organization'}</span>
          </div>
          <ChevronDown size={15} aria-hidden="true" />
        </div>

        <nav aria-label="Main navigation" className="side-nav">
          {navigation.map((group) => (
            <div className="nav-group" key={group.label}>
              <div className="nav-group-label">{group.label}</div>
              {group.items.map(({ label, path, icon: Icon }) => (
                <NavLink
                  className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
                  end={path === '/'}
                  key={path}
                  onClick={() => setMobileOpen(false)}
                  title={collapsed ? label : undefined}
                  to={path}
                >
                  <Icon aria-hidden="true" size={17} />
                  <span>{label}</span>
                  {path === '/incidents' && <span className="nav-live-dot" />}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <LifeBuoy aria-hidden="true" size={17} />
            <div>
              <strong>API-backed workspace</strong>
              <span>Only implemented backend features show live data.</span>
            </div>
          </div>
          <Link className="profile-link" to="/profile">
            <span className="avatar">{initials || 'U'}</span>
            <span className="profile-copy">
              <strong>{displayName}</strong>
              <span>{role?.replace('_', ' ') ?? 'Member'}</span>
            </span>
            <Settings aria-hidden="true" size={16} />
          </Link>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left">
            <button
              aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
              className="icon-button mobile-menu-button"
              onClick={() => setMobileOpen((value) => !value)}
              type="button"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <button
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="icon-button collapse-button"
              onClick={() => setCollapsed((value) => !value)}
              type="button"
            >
              <Command size={17} />
            </button>
            <span className="topbar-context">ResolveIQ <span>/</span> Operations</span>
          </div>
          <div className="topbar-actions">
            <span className={`connection-state ${readiness.isError || readiness.data?.status === 'not_ready' ? 'is-error' : ''}`}>
              <i /> {readinessLabel}
            </span>
            <form aria-label="Search incidents" className="global-search" onSubmit={submitSearch}>
              <Search aria-hidden="true" size={15} />
              <input
                aria-label="Search incidents"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search incidents"
                value={search}
              />
              <kbd>/</kbd>
            </form>
            <Link aria-label="Notifications (backend endpoint unavailable)" className="icon-button" title="Notifications" to="/notifications">
              <Bell size={17} />
            </Link>
            <button
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="icon-button"
              onClick={() => setTheme((value) => (value === 'dark' ? 'light' : 'dark'))}
              type="button"
            >
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <Link aria-label="Profile and settings" className="avatar top-avatar" to="/profile">
              {initials || 'U'}
            </Link>
          </div>
        </header>
        <main className="main-content">
          <Outlet />
        </main>
        <footer className="app-footer">
          <span>ResolveIQ <span className="footer-separator">·</span> Incident operations</span>
          <span>Live data only <i /></span>
        </footer>
      </div>
    </div>
  );
}
