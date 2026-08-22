import { AuthUser } from '../types';
import { useState } from 'react';
import { setApiKey } from '../api';

interface Props {
  user: AuthUser | null;
  authChecked: boolean;
  onLogin: () => void;
}

export function LoginGate({ user, authChecked, onLogin }: Props) {
  const [keyInput, setKeyInput] = useState('');
  if (authChecked && user) {
    return null;
  }

  function submitKey(e: React.FormEvent) {
    e.preventDefault();
    const k = keyInput.trim();
    if (!k) return;
    setApiKey(k);
    window.location.reload();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gradient-to-br from-slate-900/80 via-blue-900/70 to-violet-900/80 backdrop-blur-sm">
      <div className="card w-full max-w-md p-8 text-center">
        <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-blue-700 to-violet-700 flex items-center justify-center text-white font-black text-3xl">
          𝕳
        </div>
        <h1 className="text-2xl font-black tracking-tight mb-1">Hubsys Tasks</h1>
        <p className="text-sm text-slate-500 mb-6">Kanban • Ecosystem Manager</p>

        {authChecked ? (
          // Sprawdzono autentykację — user niezalogowany → ekran logowania
          <>
            <p className="text-sm text-slate-600 mb-4">
              Zaloguj się przez <strong className="text-slate-800">Hubsys OAuth</strong> lub kluczem API (homelab).
            </p>
            <button onClick={onLogin} className="btn-primary w-full !text-base !py-3 flex items-center justify-center gap-2 mb-3">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
              </svg>
              Zaloguj przez Hubsys OAuth
            </button>
            <details className="text-left">
              <summary className="text-xs text-slate-500 cursor-pointer hover:text-slate-700 mb-2">
                🔑 Lub użyj klucza API (homelab/agent)
              </summary>
              <form onSubmit={submitKey} className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="htk_..."
                  className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button type="submit" className="btn-primary !text-xs !py-2">Zapisz</button>
              </form>
              <p className="text-[10px] text-slate-400 mt-2">
                Klucz tworzy się przez <code className="bg-slate-100 px-1 rounded">task key create &lt;agent&gt;</code> na serwerze.
              </p>
            </details>
            <p className="text-xs text-slate-400 mt-6">
              OAuth 2.0 · Bezpieczne logowanie przez ekosystem Hubsys
            </p>
          </>
        ) : (
          // Pierwsze ładowanie — sprawdzamy auth
          <>
            <div className="inline-block w-10 h-10 border-4 border-slate-300 border-t-blue-700 rounded-full animate-spin mb-3" />
            <p className="text-sm text-slate-500 font-bold">Sprawdzanie sesji...</p>
          </>
        )}
      </div>
    </div>
  );
}
