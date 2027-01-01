import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { api } from '../lib/api';
import { getTokenPair, setTokenPair, subscribeToTokenPair } from '../lib/authStore';
import type { TokenPairResponse } from '../lib/types';

export interface AuthProfile {
  email: string;
  fullName?: string;
  organizationName?: string;
  organizationSlug?: string;
}

interface AuthContextValue {
  isAuthenticated: boolean;
  role: TokenPairResponse['role'] | undefined;
  organizationId: string | undefined;
  profile: AuthProfile | null;
  login: (email: string, password: string, organizationSlug?: string) => Promise<void>;
  register: (input: {
    email: string;
    password: string;
    full_name: string;
    organization_name: string;
    organization_slug: string;
  }) => Promise<void>;
  switchOrganization: (organizationId: string) => Promise<void>;
  logout: () => Promise<void>;
  revokeAllSessions: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [tokens, setTokens] = useState<TokenPairResponse | null>(getTokenPair);
  const [profile, setProfile] = useState<AuthProfile | null>(null);

  useEffect(() => subscribeToTokenPair(setTokens), []);

  useEffect(() => {
    const handleExpired = () => setProfile(null);
    window.addEventListener('resolveiq:auth-expired', handleExpired);
    return () => window.removeEventListener('resolveiq:auth-expired', handleExpired);
  }, []);

  async function login(email: string, password: string, organizationSlug?: string) {
    const nextTokens = await api.auth.login({
      email,
      password,
      ...(organizationSlug ? { organization_slug: organizationSlug } : {}),
    });
    setTokenPair(nextTokens);
    setProfile({ email });
  }

  async function register(input: {
    email: string;
    password: string;
    full_name: string;
    organization_name: string;
    organization_slug: string;
  }) {
    const nextTokens = await api.auth.register(input);
    setTokenPair(nextTokens);
    setProfile({
      email: input.email,
      fullName: input.full_name,
      organizationName: input.organization_name,
      organizationSlug: input.organization_slug,
    });
  }

  async function switchOrganization(organizationId: string) {
    const nextTokens = await api.auth.switchOrganization(organizationId);
    setTokenPair(nextTokens);
    setProfile((current) => current
      ? { ...current, organizationName: undefined, organizationSlug: undefined }
      : null);
  }

  async function logout() {
    const currentTokens = getTokenPair();
    try {
      if (currentTokens) await api.auth.logout(currentTokens.refresh_token);
    } finally {
      setTokenPair(null);
      setProfile(null);
    }
  }

  async function revokeAllSessions() {
    await api.auth.revokeAll();
    setTokenPair(null);
    setProfile(null);
  }

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated: Boolean(tokens),
        role: tokens?.role,
        organizationId: tokens?.organization_id,
        profile,
        login,
        register,
        switchOrganization,
        logout,
        revokeAllSessions,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
