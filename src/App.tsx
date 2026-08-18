import { useState } from 'react';
import { useTasks } from './hooks/useTasks';
import { KanbanBoard } from './components/KanbanBoard';
import { TaskModal } from './components/TaskModal';
import { Task, TaskStatus, PROJECT_COLORS } from './types';

export default function App() {
  const {
    tasks, stats, loading, error,
    projectFilter, setProjectFilter,
    reload, updateStatus, updateTask, createTask, deleteTask,
  } = useTasks();

  const [openTask, setOpenTask] = useState<Task | null>(null);
  const [isNewModal, setIsNewModal] = useState(false);

  function openNew() {
    setOpenTask(null);
    setIsNewModal(true);
  }
  function openExisting(t: Task) {
    setOpenTask(t);
    setIsNewModal(false);
  }
  function close() {
    setOpenTask(null);
    setIsNewModal(false);
  }

  async function handleSave(data: Partial<Task>) {
    if (isNewModal) {
      return createTask(data);
    } else if (openTask) {
      return updateTask(openTask.id, data);
    }
    throw new Error('Brak kontekstu zapisu');
  }

  const projects = stats ? Object.keys(stats.by_project).sort() : [];
  const filtered = projectFilter ? tasks.filter(t => t.project === projectFilter) : tasks;
  const done = stats?.by_status.DONE || 0;
  const progressPct = stats && stats.total > 0 ? Math.round((done / stats.total) * 100) : 0;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-[1800px] mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-700 to-violet-700 flex items-center justify-center text-white font-black text-xl">𝕳</div>
            <div>
              <h1 className="text-lg font-black tracking-tight">Hubsys Tasks</h1>
              <p className="text-xs text-slate-500 -mt-0.5">Kanban • Ecosystem Manager</p>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-6">
            <div className="text-right">
              <div className="text-xs text-slate-500 font-bold uppercase tracking-wider">Postęp</div>
              <div className="flex items-center gap-2">
                <div className="w-32 h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-emerald-500 transition-all" style={{ width: `${progressPct}%` }} />
                </div>
                <span className="text-sm font-black text-slate-700">{progressPct}%</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500 font-bold uppercase tracking-wider">Zadania</div>
              <div className="text-sm font-black">
                <span className="text-emerald-600">{done}</span>
                <span className="text-slate-400">/</span>
                <span className="text-slate-700">{stats?.total || 0}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={projectFilter}
              onChange={e => setProjectFilter(e.target.value)}
              className="input w-auto !py-1.5 !text-xs"
            >
              <option value="">Wszystkie projekty</option>
              {projects.map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            <button onClick={reload} className="btn-ghost !p-2" title="Odśwież">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
            </button>
            <button onClick={openNew} className="btn-primary">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" /></svg>
              <span className="hidden sm:inline">Nowe zadanie</span>
            </button>
          </div>
        </div>
      </header>

      {/* Project pills */}
      {projects.length > 0 && (
        <div className="bg-slate-50 border-b border-slate-200">
          <div className="max-w-[1800px] mx-auto px-4 py-2 flex items-center gap-2 overflow-x-auto">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 shrink-0">Projekty:</span>
            {projects.map(p => {
              const isActive = projectFilter === p;
              const cls = PROJECT_COLORS[p] || 'bg-slate-100 text-slate-700 border-slate-200';
              return (
                <button
                  key={p}
                  onClick={() => setProjectFilter(isActive ? '' : p)}
                  className={`badge ${isActive ? cls + ' ring-2 ring-offset-1' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'} shrink-0`}
                >
                  {p} <span className="opacity-60">({stats!.by_project[p]})</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Board */}
      <main className="flex-1 max-w-[1800px] mx-auto w-full p-4">
        {error && (
          <div className="card p-4 mb-4 border-rose-300 bg-rose-50">
            <p className="text-sm text-rose-700 font-bold">⚠ {error}</p>
          </div>
        )}
        {loading ? (
          <div className="text-center py-20 text-slate-400">
            <div className="inline-block w-10 h-10 border-4 border-slate-300 border-t-blue-700 rounded-full animate-spin mb-3" />
            <p className="font-bold">Ładowanie zadań...</p>
          </div>
        ) : (
          <KanbanBoard
            tasks={filtered}
            onMove={(id, status) => updateStatus(id, status as TaskStatus)}
            onOpen={openExisting}
          />
        )}
      </main>

      {(openTask || isNewModal) && (
        <TaskModal
          task={openTask}
          isNew={isNewModal}
          onClose={close}
          onSave={handleSave}
          onDelete={deleteTask}
        />
      )}

      <footer className="text-center py-3 text-xs text-slate-400 border-t border-slate-200 bg-white">
        Hubsys Ecosystem • Task Manager WebUI • czyta <code className="font-mono">~/.hubsys-tasks/tasks.db</code>
      </footer>
    </div>
  );
}
