import React, { useState, useEffect } from 'react';
import { Project, ProjectShare } from '../types';
import { api } from '../api';

interface Props {
  project: Project;
  onClose: () => void;
}

export const ProjectShareModal: React.FC<Props> = ({ project, onClose }) => {
  const [shares, setShares] = useState<ProjectShare[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [label, setLabel] = useState('');
  const [expiresDays, setExpiresDays] = useState<number | null>(30);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadShares = async () => {
    try {
      setLoading(true);
      const data = await api.shares.list(project.slug);
      setShares(data);
    } catch (err: any) {
      setError(err.message || 'Błąd ładowania linków udostępniania');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadShares();
  }, [project.slug]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setCreating(true);
      setError(null);
      await api.shares.create(project.slug, {
        label: label.trim() || undefined,
        expires_days: expiresDays,
      });
      setLabel('');
      await loadShares();
    } catch (err: any) {
      setError(err.message || 'Nie udało się wygenerować linku');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (shareId: string) => {
    try {
      await api.shares.delete(project.slug, shareId);
      setShares(prev => prev.filter(s => s.id !== shareId));
      setConfirmDeleteId(null);
    } catch (err: any) {
      setError(err.message || 'Nie udało się usunąć linku');
    }
  };

  const getShareUrl = (token: string) => {
    return `${window.location.origin}/share/${token}`;
  };

  const handleCopy = (share: ProjectShare) => {
    const url = getShareUrl(share.token);
    navigator.clipboard.writeText(url);
    setCopiedId(share.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return 'Bezterminowo';
    try {
      return new Date(dateStr).toLocaleDateString('pl-PL', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl space-y-6 text-slate-100 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-800 pb-4 shrink-0">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                {project.prefix}
              </span>
              <h2 className="text-xl font-bold text-white">Udostępnij projekt klientowi</h2>
            </div>
            <p className="text-xs text-slate-400">
              Generuj bezpieczne, szyfrowane tokenem linki podglądu postępów dla projektu <strong className="text-slate-200">{project.name}</strong>.
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-2 rounded-xl hover:bg-slate-800 transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Security / RODO Info Alert */}
        <div className="bg-indigo-950/40 border border-indigo-500/20 rounded-2xl p-4 text-xs text-indigo-200 shrink-0 space-y-1">
          <div className="flex items-center gap-2 font-semibold text-indigo-300">
            <span>🛡️</span>
            <span>Bezpieczeństwo i zgodność z RODO</span>
          </div>
          <p className="text-slate-300 leading-relaxed">
            Klient widzi <strong>tylko i wyłącznie</strong> postęp prac, tytuły i statusy zadań. Notatki wewnętrzne, koszty, dane osobowe programistów (assignee) oraz logi są <strong>całkowicie odfiltrowane</strong> po stronie serwera.
          </p>
        </div>

        {error && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-xl p-3 text-xs shrink-0">
            {error}
          </div>
        )}

        {/* Create Share Form */}
        <form onSubmit={handleCreate} className="bg-slate-950/60 border border-slate-800/80 rounded-2xl p-4 shrink-0 space-y-3">
          <div className="text-xs font-semibold text-slate-200">Utwórz nowy link podglądu</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] text-slate-400 mb-1">Etykieta / Dla kogo</label>
              <input
                type="text"
                value={label}
                onChange={e => setLabel(e.target.value)}
                placeholder="np. Klient ACME Corp, Inwestorzy..."
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Ważność linku</label>
              <select
                value={expiresDays === null ? 'never' : expiresDays}
                onChange={e => setExpiresDays(e.target.value === 'never' ? null : Number(e.target.value))}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500 transition-colors"
              >
                <option value="7">7 dni</option>
                <option value="30">30 dni (zalecane)</option>
                <option value="90">90 dni</option>
                <option value="365">1 rok</option>
                <option value="never">Bez limitu (Nigdy)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={creating}
              className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-medium px-4 py-2 rounded-xl transition-all shadow-md shadow-indigo-600/20 flex items-center gap-1.5"
            >
              {creating ? 'Generowanie...' : '✨ Wygeneruj link podglądu'}
            </button>
          </div>
        </form>

        {/* Existing Shares List */}
        <div className="space-y-3 flex-1 overflow-y-auto pr-1">
          <div className="text-xs font-semibold text-slate-400 flex items-center justify-between">
            <span>Aktywne linki dostępu ({shares.length})</span>
          </div>

          {loading ? (
            <div className="text-center py-8 text-xs text-slate-500">Ładowanie linków...</div>
          ) : shares.length === 0 ? (
            <div className="text-center py-8 border border-dashed border-slate-800 rounded-2xl text-xs text-slate-500">
              Brak wygenerowanych linków dla tego projektu.
            </div>
          ) : (
            <div className="space-y-2.5">
              {shares.map(s => {
                const isCopied = copiedId === s.id;
                const isExpired = s.is_expired;

                return (
                  <div
                    key={s.id}
                    className={`bg-slate-950/80 border rounded-2xl p-3.5 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isExpired ? 'border-rose-900/30 opacity-60' : 'border-slate-800/80'
                    }`}
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-xs text-white">
                          {s.label || 'Link bez nazwy'}
                        </span>
                        {isExpired ? (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20">
                            Wygasł
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                            Aktywny
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-[11px] text-slate-400 flex-wrap">
                        <span>Utworzono: {formatDate(s.created_at)}</span>
                        <span>•</span>
                        <span>Ważny: {s.expires_at ? formatDate(s.expires_at) : 'Bezterminowo'}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleCopy(s)}
                        className={`text-xs font-medium px-3 py-1.5 rounded-xl border transition-all flex items-center gap-1 ${
                          isCopied
                            ? 'bg-emerald-600 text-white border-emerald-500'
                            : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700 hover:text-white'
                        }`}
                      >
                        {isCopied ? '✓ Skopiowano!' : '🔗 Kopiuj link'}
                      </button>
                      <a
                        href={getShareUrl(s.token)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-indigo-400 hover:text-indigo-300 p-1.5 hover:bg-slate-800 rounded-lg transition-colors"
                        title="Otwórz podgląd w nowej karcie"
                      >
                        ↗
                      </a>
                      {confirmDeleteId === s.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleDelete(s.id)}
                            className="text-xs px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold"
                          >
                            Odwołaj
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-xs px-2 py-1 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
                          >
                            Anuluj
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(s.id)}
                          className="text-xs text-rose-400 hover:text-rose-300 p-1.5 hover:bg-rose-500/10 rounded-lg transition-colors"
                          title="Odwołaj dostęp"
                        >
                          🗑️
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-2 flex justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors"
          >
            Zamknij
          </button>
        </div>
      </div>
    </div>
  );
};
