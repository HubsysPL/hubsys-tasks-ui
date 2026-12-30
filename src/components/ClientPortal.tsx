import React, { useState, useEffect } from 'react';
import { api } from '../api';
import { PublicProjectData, STATUS_META, getColorClasses } from '../types';

interface Props {
  token: string;
}

export const ClientPortal: React.FC<Props> = ({ token }) => {
  const [data, setData] = useState<PublicProjectData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'IN_PROGRESS' | 'DONE' | 'TODO'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setLoading(true);
    setError(null);
    api.public.getProject(token)
      .then(res => {
        setData(res);
        setLoading(false);
      })
      .catch(err => {
        setError(err.message || 'Nie udało się załadować projektu. Link mógł wygasnąć lub zostać odwołany.');
        setLoading(false);
      });
  }, [token]);

  const formatDate = (dateStr: string | null | undefined) => {
    if (!dateStr) return null;
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('pl-PL', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-slate-400 font-medium text-lg">Ładowanie podglądu projektu...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-slate-800/80 border border-slate-700 rounded-2xl p-8 text-center shadow-2xl backdrop-blur-sm">
          <div className="w-16 h-16 bg-rose-500/10 border border-rose-500/20 text-rose-400 rounded-2xl flex items-center justify-center mx-auto mb-5 text-2xl font-bold">
            ⚠️
          </div>
          <h1 className="text-xl font-bold text-white mb-2">Brak dostępu do projektu</h1>
          <p className="text-slate-400 text-sm mb-6 leading-relaxed">
            {error || 'Link do podglądu projektu jest nieprawidłowy, wygasł lub został odwołany przez kierownika projektu.'}
          </p>
          <div className="pt-4 border-t border-slate-700/60 text-xs text-slate-500">
            Skontaktuj się z zespołem realizującym projekt, aby otrzymać nowy link dostępu.
          </div>
        </div>
      </div>
    );
  }

  const { project, summary, tasks, share } = data;
  const projectColors = getColorClasses(project.color);

  // Filter tasks
  const filteredTasks = tasks.filter(t => {
    if (statusFilter === 'IN_PROGRESS' && t.status !== 'IN_PROGRESS' && t.status !== 'REVIEW') return false;
    if (statusFilter === 'DONE' && t.status !== 'DONE') return false;
    if (statusFilter === 'TODO' && t.status !== 'TODO' && t.status !== 'BLOCKED') return false;
    
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchId = (t.key?.toLowerCase().includes(q) ?? false) || t.id.toLowerCase().includes(q);
      const matchTitle = t.title.toLowerCase().includes(q);
      const matchDesc = t.description?.toLowerCase().includes(q);
      return matchId || matchTitle || matchDesc;
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans antialiased selection:bg-indigo-500 selection:text-white">
      {/* Top Navigation / Brand */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white font-black text-sm shadow-md shadow-indigo-500/20">
              {project.prefix || 'H'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-white tracking-tight">{project.name}</span>
                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${projectColors.pill}`}>
                  {project.prefix}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-medium">Portal Klienta • Podgląd postępu prac</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {share.label && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-800 text-slate-300 text-xs border border-slate-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Dla: <strong className="text-white font-medium">{share.label}</strong>
              </span>
            )}
            {share.expires_at && (
              <span className="text-xs text-slate-500 hidden md:inline">
                Ważny do: {formatDate(share.expires_at)}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Project Header Banner */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-semibold">
                <span>Status:</span>
                <span className="uppercase text-white tracking-wider">{project.status || 'W realizacji'}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                {project.name}
              </h1>
              {project.description && (
                <p className="text-slate-300 text-sm leading-relaxed">
                  {project.description}
                </p>
              )}
              {project.website && (
                <div className="pt-2">
                  <a
                    href={project.website}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-indigo-400 hover:text-indigo-300 font-medium transition-colors"
                  >
                    Odwiedź stronę projektu ↗
                  </a>
                </div>
              )}
            </div>

            {/* Overall Progress Dial / Big Percentage */}
            <div className="bg-slate-950/60 border border-slate-800/80 rounded-2xl p-5 flex flex-col items-center justify-center min-w-[200px] text-center backdrop-blur-sm">
              <span className="text-xs font-medium text-slate-400 mb-1">Całkowity postęp</span>
              <div className="text-4xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">
                {summary.percent}%
              </div>
              <span className="text-xs text-slate-500 mt-1">
                {summary.done} z {summary.total} zadań ukończone
              </span>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mt-8 space-y-2">
            <div className="flex justify-between text-xs text-slate-400 font-medium">
              <span>Postęp realizacji</span>
              <span>{summary.percent}%</span>
            </div>
            <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden border border-slate-800 flex">
              <div
                className="bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500 ease-out"
                style={{ width: `${(summary.done / (summary.total || 1)) * 100}%` }}
                title={`Ukończone: ${summary.done}`}
              />
              <div
                className="bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-500 ease-out"
                style={{ width: `${((summary.in_progress + summary.review) / (summary.total || 1)) * 100}%` }}
                title={`W toku: ${summary.in_progress + summary.review}`}
              />
              <div
                className="bg-slate-700 transition-all duration-500 ease-out"
                style={{ width: `${(summary.todo / (summary.total || 1)) * 100}%` }}
                title={`Zaplanowane: ${summary.todo}`}
              />
            </div>
          </div>
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 sm:p-5">
            <div className="text-slate-400 text-xs font-medium mb-1">Wszystkie zadania</div>
            <div className="text-2xl sm:text-3xl font-bold text-white">{summary.total}</div>
            <div className="text-[11px] text-slate-500 mt-1">Zakres projektu</div>
          </div>
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 sm:p-5">
            <div className="text-emerald-400 text-xs font-medium mb-1">Ukończone</div>
            <div className="text-2xl sm:text-3xl font-bold text-emerald-400">{summary.done}</div>
            <div className="text-[11px] text-slate-500 mt-1">Wdrożone i odebrane</div>
          </div>
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 sm:p-5">
            <div className="text-blue-400 text-xs font-medium mb-1">W toku & Recenzja</div>
            <div className="text-2xl sm:text-3xl font-bold text-blue-400">{summary.in_progress + summary.review}</div>
            <div className="text-[11px] text-slate-500 mt-1">Aktywnie realizowane</div>
          </div>
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-4 sm:p-5">
            <div className="text-slate-400 text-xs font-medium mb-1">Do realizacji</div>
            <div className="text-2xl sm:text-3xl font-bold text-slate-300">{summary.todo}</div>
            <div className="text-[11px] text-slate-500 mt-1">Kolejka prac</div>
          </div>
        </div>

        {/* Tasks Section with Filter Bar */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            {/* Filter Tabs */}
            <div className="flex items-center gap-1.5 p-1 bg-slate-900 border border-slate-800 rounded-xl w-full sm:w-auto overflow-x-auto">
              <button
                onClick={() => setStatusFilter('ALL')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  statusFilter === 'ALL'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                Wszystkie ({tasks.length})
              </button>
              <button
                onClick={() => setStatusFilter('IN_PROGRESS')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  statusFilter === 'IN_PROGRESS'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                W toku ({summary.in_progress + summary.review})
              </button>
              <button
                onClick={() => setStatusFilter('DONE')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  statusFilter === 'DONE'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                Ukończone ({summary.done})
              </button>
              <button
                onClick={() => setStatusFilter('TODO')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  statusFilter === 'TODO'
                    ? 'bg-slate-700 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                Zaplanowane ({summary.todo})
              </button>
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-64">
              <input
                type="text"
                placeholder="Szukaj zadań..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-1.5 pl-9 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
              />
              <span className="absolute left-3 top-2 text-slate-500 text-xs">🔍</span>
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-2 text-slate-500 hover:text-slate-300 text-xs"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Task List */}
          {filteredTasks.length === 0 ? (
            <div className="bg-slate-900/40 border border-slate-800 rounded-2xl p-12 text-center">
              <p className="text-slate-400 text-sm">Brak zadań pasujących do wybranego filtra.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredTasks.map(task => {
                const statusMeta = STATUS_META[task.status] || { label: task.status, color: 'text-slate-400', dot: 'bg-slate-400' };
                const isDone = task.status === 'DONE';

                return (
                  <div
                    key={task.id}
                    className={`bg-slate-900/70 border rounded-2xl p-5 transition-all hover:border-slate-700 ${
                      isDone ? 'border-emerald-950/40 bg-emerald-950/5' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded-md border border-slate-700/60">
                            {task.key || task.id}
                          </span>
                          <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                            task.status === 'DONE' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                            task.status === 'IN_PROGRESS' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' :
                            task.status === 'REVIEW' ? 'bg-violet-500/10 text-violet-400 border-violet-500/20' :
                            task.status === 'BLOCKED' ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' :
                            'bg-slate-800 text-slate-300 border-slate-700'
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                            {statusMeta.label}
                          </span>
                          {task.estimate_min && task.estimate_min > 0 && (
                            <span className="text-[11px] text-slate-400 bg-slate-800/50 px-2 py-0.5 rounded-md border border-slate-700/40">
                              ⏱️ {(task.estimate_min / 60).toFixed(1)}h
                            </span>
                          )}
                        </div>

                        <h3 className={`text-base font-semibold ${isDone ? 'text-slate-300 line-through decoration-slate-600' : 'text-white'}`}>
                          {task.title}
                        </h3>

                        {task.description && (
                          <p className="text-slate-400 text-xs sm:text-sm leading-relaxed whitespace-pre-line pt-1">
                            {task.description}
                          </p>
                        )}
                      </div>

                      {/* Dates */}
                      <div className="text-right sm:self-start text-[11px] text-slate-500 shrink-0">
                        {isDone && task.completed_at ? (
                          <div className="text-emerald-400/80 font-medium">
                            Ukończono: {formatDate(task.completed_at)}
                          </div>
                        ) : (
                          <div>Utworzono: {formatDate(task.created_at)}</div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-8 mt-16 text-center text-xs text-slate-600">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© {new Date().getFullYear()} Hubsys Tasks • Bezpieczny portal podglądu postępu prac</p>
          <div className="flex items-center gap-4 text-slate-500">
            <span>🔒 Ochrona RODO & poufności danych</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
