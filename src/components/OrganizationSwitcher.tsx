import { useState, useEffect, useRef } from 'react';
import { OrganizationSummary } from '../types';

interface Props {
  organizations: OrganizationSummary[];
  activeOrganization: OrganizationSummary | null;
  onSelect: (orgId: string) => void;
  onCreate: (name: string) => Promise<unknown>;
}

const ROLE_LABELS: Record<string, string> = {
  owner: 'Właściciel',
  admin: 'Admin',
  member: 'Członek',
  viewer: 'Podgląd',
};

export function OrganizationSwitcher({ organizations, activeOrganization, onSelect, onCreate }: Props) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setCreating(false);
        setError(null);
      }
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
        setCreating(false);
      }
    }
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  if (organizations.length === 0) {
    return null;
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setSubmitting(true);
    setError(null);
    try {
      await onCreate(trimmed);
      setNewName('');
      setCreating(false);
      setOpen(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Nie udało się utworzyć organizacji');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/80 text-indigo-900 text-xs font-semibold cursor-pointer transition-all"
        title="Przełącz organizację / przestrzeń roboczą"
      >
        <span className="w-5 h-5 rounded-md bg-indigo-600 text-white text-[10px] font-black inline-flex items-center justify-center shrink-0">
          {(activeOrganization?.name || 'O')[0].toUpperCase()}
        </span>
        <span className="font-bold truncate max-w-[110px] sm:max-w-[150px]">
          {activeOrganization?.name || 'Organizacja'}
        </span>
        {activeOrganization?.role && (
          <span className="hidden xl:inline text-[10px] uppercase tracking-wider px-1.5 py-0.2 rounded bg-white/80 text-indigo-700 border border-indigo-200 font-bold">
            {ROLE_LABELS[activeOrganization.role] ?? activeOrganization.role}
          </span>
        )}
        <svg className={`w-3 h-3 text-indigo-400 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-1.5 w-72 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden text-xs">
          <div className="px-3.5 py-2 border-b border-slate-100 flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Organizacje</span>
            <span className="text-[10px] font-mono text-slate-400">{organizations.length}</span>
          </div>

          <div className="max-h-60 overflow-y-auto py-1">
            {organizations.map((org) => {
              const selected = activeOrganization?.id === org.id;
              return (
                <button
                  key={org.id}
                  type="button"
                  onClick={() => {
                    onSelect(org.id);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2 flex items-center justify-between gap-2 transition-colors ${
                    selected ? 'bg-indigo-50 text-indigo-800 font-bold' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${selected ? 'bg-indigo-600' : 'bg-slate-300'}`} />
                    <span className="truncate">{org.name}</span>
                    {org.is_personal && (
                      <span className="text-[9px] uppercase px-1 py-0.2 rounded bg-slate-100 text-slate-500 font-bold shrink-0">
                        Osobista
                      </span>
                    )}
                  </span>
                  {org.role && (
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {ROLE_LABELS[org.role] ?? org.role}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="border-t border-slate-100 p-2.5 bg-slate-50/70">
            {creating ? (
              <form onSubmit={handleCreate} className="space-y-2">
                {error && <p className="text-[11px] text-rose-600 font-semibold">{error}</p>}
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nazwa organizacji..."
                  className="input !py-1.5 text-xs"
                  autoFocus
                  required
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => { setCreating(false); setError(null); }}
                    className="btn-ghost !py-1 !px-2 !text-xs"
                  >
                    Anuluj
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || !newName.trim()}
                    className="btn-primary !py-1 !px-2.5 !text-xs"
                  >
                    {submitting ? 'Tworzenie...' : 'Utwórz'}
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="w-full text-left px-2 py-1.5 rounded-lg text-indigo-700 hover:bg-indigo-100/70 font-bold flex items-center gap-1.5 transition-colors"
              >
                <span>＋</span>
                <span>Nowa organizacja</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
