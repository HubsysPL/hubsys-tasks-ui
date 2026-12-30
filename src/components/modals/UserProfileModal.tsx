import { useState } from 'react';
import { AuthProvidersConfig, AuthUser, OrganizationSummary } from '../../types';
import { api } from '../../api';
import { formatMemberName, formatShortDateTime, getEffectiveRole } from '../../utils';
import { UserAvatar } from '../common/UserAvatar';
import { InlineConfirm } from '../common/InlineConfirm';

interface Props {
  user: AuthUser;
  authConfig: AuthProvidersConfig | null;
  activeOrganization: OrganizationSummary | null;
  onRefreshAuth: () => Promise<void>;
  onOpenNotifications: () => void;
  onOpenApiKeys: () => void;
  onClose: () => void;
}

const ROLE_NAMES: Record<string, string> = {
  owner: 'Właściciel',
  admin: 'Administrator',
  lead: 'Lider',
  member: 'Członek',
  viewer: 'Podgląd (Viewer)',
};

export function UserProfileModal({
  user,
  authConfig,
  activeOrganization,
  onRefreshAuth,
  onOpenNotifications,
  onOpenApiKeys,
  onClose,
}: Props) {
  const [confirmUnlinkId, setConfirmUnlinkId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveRole = getEffectiveRole(user, activeOrganization);
  const identities = user.identities ?? [];
  const linkedProviderIds = new Set(identities.map(i => i.provider));
  const linkableProviders = (authConfig?.mode === 'selfhosted' ? authConfig.providers : [])
    .filter(p => !linkedProviderIds.has(p.id));

  async function handleUnlink(identityId: string) {
    setBusy(true);
    setError(null);
    try {
      await api.identities.unlink(identityId);
      setConfirmUnlinkId(null);
      await onRefreshAuth();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Nie udało się odłączyć tożsamości');
    } finally {
      setBusy(false);
    }
  }

  const loginMethodLabel = user.source === 'api_key'
    ? 'Klucz API'
    : user.mode === 'saas'
      ? 'Hubsys WDO (OAuth 2.0)'
      : 'Sesja OAuth / OIDC';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div className="card w-full max-w-md max-h-[90vh] overflow-y-auto p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-black">Profil</h2>
          <button type="button" onClick={onClose} className="btn-ghost !p-1.5">✕</button>
        </div>

        <div className="flex flex-col items-center text-center mb-4">
          <UserAvatar name={user.name} avatarUrl={user.avatar_url} size="lg" className="mb-3 ring-4 ring-blue-100" />
          <h3 className="text-lg font-bold">{formatMemberName(user.name)}</h3>
          {user.email && <p className="text-sm text-slate-600">{user.email}</p>}
          {activeOrganization && (
            <span className="mt-1.5 badge bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px]">
              🏢 {activeOrganization.name}
            </span>
          )}
        </div>

        {error && (
          <div className="mb-3 p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
            ⚠ {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 text-xs mb-4">
          <div className="bg-slate-50 rounded-lg p-3">
            <div className="text-slate-500">👤 Rola</div>
            <div className="font-bold text-sm mt-1">
              {effectiveRole ? (ROLE_NAMES[effectiveRole] ?? effectiveRole) : 'Członek'}
            </div>
          </div>
          <div className="bg-slate-50 rounded-lg p-3">
            <div className="text-slate-500">🔑 Logowanie</div>
            <div className="font-bold text-sm mt-1">{loginMethodLabel}</div>
          </div>
          <div className="bg-slate-50 rounded-lg p-3">
            <div className="text-slate-500">⚙️ Tryb</div>
            <div className="font-bold text-sm mt-1">
              {(user.mode ?? authConfig?.mode) === 'saas' ? 'Hubsys SaaS' : 'Self-Hosted'}
            </div>
          </div>
          <div className="bg-slate-50 rounded-lg p-3">
            <div className="text-slate-500">⏱️ Sesja</div>
            <div className="font-bold text-sm mt-1">
              {user.expires_at ? formatShortDateTime(user.expires_at * 1000) : 'Aktywna'}
            </div>
          </div>
        </div>

        {identities.length > 0 && (
          <div className="mb-4 space-y-2">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
              Powiązane tożsamości ({identities.length})
            </div>
            {confirmUnlinkId && (
              <InlineConfirm
                message="Odłączyć tę metodę logowania od konta?"
                confirmLabel="Odłącz"
                busy={busy}
                onCancel={() => setConfirmUnlinkId(null)}
                onConfirm={() => handleUnlink(confirmUnlinkId)}
              />
            )}
            <ul className="space-y-1.5">
              {identities.map(id => (
                <li key={id.id} className="flex items-center justify-between gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs">
                  <div className="min-w-0">
                    <span className="font-bold uppercase text-slate-800">{id.provider}</span>
                    {id.hid && <span className="ml-2 font-mono text-[10px] text-indigo-700 bg-indigo-50 px-1.5 py-0.5 rounded">{id.hid}</span>}
                    {id.email && <div className="text-[11px] text-slate-500 truncate">{id.email}</div>}
                  </div>
                  {identities.length > 1 && user.source !== 'api_key' && (
                    <button
                      type="button"
                      onClick={() => setConfirmUnlinkId(id.id)}
                      className="text-rose-600 hover:text-rose-800 font-bold text-[11px] shrink-0"
                    >
                      Odłącz
                    </button>
                  )}
                </li>
              ))}
            </ul>

            {linkableProviders.length > 0 && user.source !== 'api_key' && (
              <div className="pt-1 flex flex-wrap gap-1.5">
                {linkableProviders.map(p => (
                  <a
                    key={p.id}
                    href={`/api/auth/link/${encodeURIComponent(p.id)}`}
                    className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold"
                  >
                    + Połącz {p.label}
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => { onClose(); onOpenNotifications(); }}
            className="w-full py-2 px-3 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl text-xs font-bold text-blue-900 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <span>🔔</span>
            <span>Powiadomienia Hubsys Flow</span>
          </button>
          <button
            type="button"
            onClick={() => { onClose(); onOpenApiKeys(); }}
            className="w-full py-2 px-3 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl text-xs font-bold text-amber-900 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <span>🔑</span>
            <span>Zarządzaj kluczami API i tokenami AI</span>
          </button>
        </div>
      </div>
    </div>
  );
}
