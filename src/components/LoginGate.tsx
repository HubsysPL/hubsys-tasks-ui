import { AuthUser } from '../types';

interface Props {
  user: AuthUser | null;
  authChecked: boolean;
  onLogin: () => void;
}

export function LoginGate({ user, authChecked, onLogin }: Props) {
  if (authChecked && user) {
    return null;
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
            <p className="text-sm text-slate-600 mb-6">
              Zaloguj się przez <strong className="text-slate-800">Hubsys OAuth</strong>, żeby zobaczyć tablicę zadań.
            </p>
            <button onClick={onLogin} className="btn-primary w-full !text-base !py-3 flex items-center justify-center gap-2">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
              </svg>
              Zaloguj się przez Hubsys
            </button>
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
