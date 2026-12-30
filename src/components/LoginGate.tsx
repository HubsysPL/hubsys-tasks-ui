import { useState } from 'react';
import { AuthProvidersConfig, AuthUser } from '../types';
import { setApiKey } from '../api';
import { AUTH_ERROR_MESSAGES } from '../utils';

interface Props {
  user: AuthUser | null;
  authChecked: boolean;
  authConfig: AuthProvidersConfig | null;
  authError?: string | null;
  onLogin: (redirectUrl?: string) => void;
  onBackToLanding?: () => void;
}

const PROVIDER_STYLE: Record<string, { icon: string; className: string }> = {
  wdo:      { icon: '𝕳', className: 'btn-primary' },
  oidc:     { icon: '🔐', className: 'bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition' },
  google:   { icon: 'G',  className: 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-bold rounded-xl transition' },
  github:   { icon: '⌥',  className: 'bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl transition' },
  facebook: { icon: 'f',  className: 'bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition' },
};

export function LoginGate({ user, authChecked, authConfig, authError, onLogin, onBackToLanding }: Props) {
  const [keyInput, setKeyInput] = useState('');

  if (authChecked && (user || (authConfig?.mode === 'selfhosted' && authConfig?.open_mode))) {
    return null;
  }

  function submitKey(e: React.FormEvent) {
    e.preventDefault();
    const k = keyInput.trim();
    if (!k) return;
    setApiKey(k);
    window.location.reload();
  }

  const mode = authConfig?.mode ?? 'selfhosted';
  const providers = authConfig?.providers ?? [];
  const apiKeyLogin = authConfig?.api_key_login ?? true;
  const friendlyError = authError ? (AUTH_ERROR_MESSAGES[authError] || `Błąd logowania: ${authError}`) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gradient-to-br from-slate-900/85 via-blue-950/75 to-violet-950/85 backdrop-blur-sm">
      <div className="card w-full max-w-md p-8 text-center">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-blue-700 to-violet-700 flex items-center justify-center text-white font-black text-3xl shadow-lg">
          𝕳
        </div>
        <h1 className="text-2xl font-black tracking-tight mb-1">Hubsys Tasks</h1>
        <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-6">
          {mode === 'saas' ? 'Hubsys SaaS · Multi-Tenant' : 'Open-Core · Self-Hosted'}
        </p>

        {authChecked ? (
          <>
            {friendlyError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold text-left">
                ⚠ {friendlyError}
              </div>
            )}

            {providers.length > 0 ? (
              <div className="space-y-2.5 mb-5">
                {providers.map((provider) => {
                  const style = PROVIDER_STYLE[provider.id] ?? PROVIDER_STYLE.oidc;
                  return (
                    <button
                      key={provider.id}
                      type="button"
                      onClick={() => onLogin(provider.redirect_url)}
                      className={`${style.className} w-full !text-sm !py-3 px-4 flex items-center justify-center gap-2.5 cursor-pointer`}
                    >
                      <span className="font-black text-base leading-none">{style.icon}</span>
                      <span>Zaloguj przez {provider.label}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="mb-5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs text-left">
                Nie skonfigurowano jeszcze żadnego dostawcy OAuth/OIDC dla tej instancji. Zaloguj się kluczem API poniżej lub skonfiguruj dostawcę w pliku <code className="font-mono">.env</code>.
              </div>
            )}

            {apiKeyLogin && (
              <details className="text-left" open={providers.length === 0}>
                <summary className="text-xs text-slate-500 cursor-pointer hover:text-slate-700 mb-2 font-medium">
                  🔑 Lub użyj klucza API (CLI / agent / homelab)
                </summary>
                <form onSubmit={submitKey} className="mt-2 flex gap-2">
                  <input
                    type="password"
                    value={keyInput}
                    onChange={(e) => setKeyInput(e.target.value)}
                    placeholder="htk_..."
                    className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    autoComplete="off"
                  />
                  <button type="submit" className="btn-primary !text-xs !py-2">Zapisz</button>
                </form>
                <p className="text-[10px] text-slate-400 mt-2">
                  Klucz utworzysz komendą <code className="bg-slate-100 px-1 rounded">tasks key create &lt;nazwa&gt;</code> lub w ustawieniach konta.
                </p>
              </details>
            )}

            <p className="text-xs text-slate-400 mt-6">
              {mode === 'saas'
                ? 'OAuth 2.0 · Logowanie wyłącznie kontem Hubsys WDO'
                : 'OAuth 2.0 / OIDC · Bezpieczne logowanie Open-Core'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs">
              {onBackToLanding && (
                <button
                  type="button"
                  onClick={onBackToLanding}
                  className="text-slate-500 hover:text-slate-800 font-semibold transition cursor-pointer"
                >
                  ← Strona główna
                </button>
              )}
              <a
                href="https://docs.hubsys.pl/tasks/introduction"
                target="_blank"
                rel="noopener noreferrer"
                className="text-hubsys-action hover:underline font-semibold"
              >
                Dokumentacja (docs.hubsys.pl) ↗
              </a>
            </div>
          </>
        ) : (
          <>
            <div className="inline-block w-10 h-10 border-4 border-slate-300 border-t-blue-700 rounded-full animate-spin mb-3" />
            <p className="text-sm text-slate-500 font-bold">Sprawdzanie sesji...</p>
          </>
        )}
      </div>
    </div>
  );
}
