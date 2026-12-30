import { useState, useEffect, useCallback, useMemo } from 'react';
import { AuthProvidersConfig, AuthUser, OrganizationSummary } from '../types';
import { api, clearApiKey, getActiveOrganizationId, setActiveOrganizationId } from '../api';
import { canUserManage, canUserWrite } from '../utils';

const FALLBACK_PROVIDERS: AuthProvidersConfig = {
  mode: 'selfhosted',
  open_mode: false,
  api_key_login: true,
  providers: [{ id: 'wdo', label: 'Hubsys WDO', redirect_url: '/api/auth/login' }],
};

function readAuthErrorFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return new URL(window.location.href).searchParams.get('auth_error');
  } catch {
    return null;
  }
}

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authConfig, setAuthConfig] = useState<AuthProvidersConfig | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState<string | null>(readAuthErrorFromUrl);
  const [activeOrgId, setActiveOrgIdState] = useState<string | null>(getActiveOrganizationId);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('auth_error')) {
        url.searchParams.delete('auth_error');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {}
  }, []);

  const syncUserAndOrg = useCallback((nextUser: AuthUser | null) => {
    setUser(nextUser);
    if (!nextUser) {
      return;
    }
    const orgs = nextUser.organizations ?? [];
    if (orgs.length === 0) {
      return;
    }
    const stored = getActiveOrganizationId();
    const validStored = stored && orgs.some(o => o.id === stored || o.slug === stored) ? stored : null;
    const resolved = validStored || nextUser.active_organization_id || orgs[0]?.id || null;
    setActiveOrganizationId(resolved);
    setActiveOrgIdState(resolved);
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const [providersRes, meRes] = await Promise.all([
        api.authProviders().catch(() => FALLBACK_PROVIDERS),
        api.me().catch(() => null),
      ]);
      setAuthConfig(providersRes);
      if (!meRes) {
        clearApiKey();
        syncUserAndOrg(null);
      } else {
        syncUserAndOrg(meRes);
      }
    } finally {
      setAuthChecked(true);
    }
  }, [syncUserAndOrg]);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const organizations: OrganizationSummary[] = useMemo(
    () => user?.organizations ?? [],
    [user],
  );

  const activeOrganization = useMemo(
    () => organizations.find(o => o.id === activeOrgId || o.slug === activeOrgId) ?? organizations[0] ?? null,
    [organizations, activeOrgId],
  );

  const switchOrganization = useCallback((orgId: string) => {
    setActiveOrganizationId(orgId);
    setActiveOrgIdState(orgId);
  }, []);

  const createOrganization = useCallback(async (name: string) => {
    const created = await api.organizations.create({ name });
    setActiveOrganizationId(created.id);
    setActiveOrgIdState(created.id);
    await refreshAuth();
    return created;
  }, [refreshAuth]);

  const login = useCallback((redirectUrl?: string) => {
    setAuthError(null);
    api.login(redirectUrl);
  }, []);

  const logout = useCallback(async () => {
    await api.logout().catch(() => {});
    clearApiKey();
    setActiveOrganizationId(null);
    setActiveOrgIdState(null);
    setUser(null);
  }, []);

  const isOpenMode = Boolean(authConfig?.mode === 'selfhosted' && authConfig?.open_mode);
  const canWrite = useMemo(() => canUserWrite(user, activeOrganization, isOpenMode), [user, activeOrganization, isOpenMode]);
  const canManage = useMemo(() => canUserManage(user, activeOrganization, isOpenMode), [user, activeOrganization, isOpenMode]);

  return {
    user,
    authConfig,
    authChecked,
    authError,
    isOpenMode,
    organizations,
    activeOrgId: activeOrganization?.id ?? activeOrgId,
    activeOrganization,
    canWrite,
    canManage,
    login,
    logout,
    refreshAuth,
    switchOrganization,
    createOrganization,
  };
}
