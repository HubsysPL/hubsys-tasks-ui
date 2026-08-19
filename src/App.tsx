import { useState } from 'react';
import { useTasks } from './hooks/useTasks';
import { KanbanBoard } from './components/KanbanBoard';
import { TaskModal } from './components/TaskModal';
import { ProjectManager } from './components/ProjectManager';
import { MemberManager } from './components/MemberManager';
import { LoginGate } from './components/LoginGate';
import { Task, TaskStatus, PROJECT_COLORS } from './types';

export default function App() {
  const {
    tasks, stats, projects, members, loading, error,
    user, authChecked, login, logout,
    projectFilter, setProjectFilter,
    reload, reloadProjects, reloadMembers,
    updateStatus, updateTask, createTask, deleteTask,
    assign, unassign,
    createProject, updateProject, deleteProject,
    createMember, updateMember, deleteMember,
  } = useTasks();

  const [openTask, setOpenTask] = useState<Task | null>(null);
  const [isNewModal, setIsNewModal] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [showMembers, setShowMembers] = useState(false);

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

  const projectsList = projects.length > 0 ? projects.filter(p => p.is_active) : (stats ? Object.keys(stats.by_project).sort().map(s => ({ slug: s, name: s, prefix: s.substring(0, 3).toUpperCase(), color: 'gray', is_active: true, description: null, task_count: stats.by_project[s], done_count: 0 })) : []);
  const filtered = projectFilter ? tasks.filter(t => t.project === projectFilter) : tasks;
  const done = stats?.by_status.DONE || 0;
  const progressPct = stats && stats.total > 0 ? Math.round((done / stats.total) * 100) : 0;

  // Gate autoryzacji: jeśli auth sprawdzony i brak usera — pokazuj tylko LoginGate
  if (authChecked && !user) {
    return <LoginGate user={null} authChecked={authChecked} onLogin={login} />;
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* LoginGate podczas ładowania (auth jeszcze nie sprawdzone) */}
      {!authChecked && <LoginGate user={null} authChecked={authChecked} onLogin={login} />}
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-[1800px] mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-700 to-violet-700 flex items-center justify-center text-white font-black text-xl">�</div>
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
            {authChecked && (
              user ? (
                <div className="flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-full pl-1 pr-1 py-1">
                  <span className="w-7 h-7 rounded-full bg-blue-700 text-white text-xs font-black flex items-center justify-center">
                    {(user.name || '?')[0].toUpperCase()}
                  </span>
                  <span className="text-xs font-bold text-slate-700 hidden sm:inline max-w-[140px] truncate">{user.name}</span>
                  <button onClick={logout} className="btn-ghost !p-1.5 text-slate-500 hover:text-rose-600" title="Wyloguj">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                  </button>
                </div>
              ) : (
                <button onClick={login} className="btn-primary !py-1.5 !text-xs">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" /></svg>
                  <span className="hidden sm:inline">Zaloguj</span>
                </button>
              )
            )}
            <button onClick={() => setShowProjects(true)} className="btn-ghost !p-2 !text-xs" title="Zarządzaj projektami">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" /></svg>
              <span className="hidden lg:inline ml-1">Projekty ({projects.length})</span>
            </button>
            <button onClick={() => setShowMembers(true)} className="btn-ghost !p-2 !text-xs" title="Zarządzaj zespołem">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
              <span className="hidden lg:inline ml-1">Zespół ({members.length})</span>
            </button>
            <select
              value={projectFilter}
              onChange={e => setProjectFilter(e.target.value)}
              className="input w-auto !py-1.5 !text-xs"
            >
              <option value="">Wszystkie projekty</option>
              {projectsList.map(p => (
                <option key={p.slug} value={p.slug}>{p.slug}</option>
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
      {projectsList.length > 0 && (
        <div className="bg-slate-50 border-b border-slate-200">
          <div className="max-w-[1800px] mx-auto px-4 py-2 flex items-center gap-2 overflow-x-auto">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 shrink-0">Projekty:</span>
            {projectsList.map(p => {
              const isActive = projectFilter === p.slug;
              const cls = PROJECT_COLORS[p.slug] || 'bg-slate-100 text-slate-700 border-slate-200';
              return (
                <button
                  key={p.slug}
                  onClick={() => setProjectFilter(isActive ? '' : p.slug)}
                  className={`badge ${isActive ? cls + ' ring-2 ring-offset-1' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'} shrink-0`}
                >
                  {p.slug} <span className="opacity-60">({p.task_count})</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Team members */}
      {members.length > 0 && (
        <div className="bg-white border-b border-slate-200">
          <div className="max-w-[1800px] mx-auto px-4 py-1.5 flex items-center gap-2 overflow-x-auto">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 shrink-0">Zespół:</span>
            {members.map(m => (
              <span key={m.id} className="badge bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                👤 {m.name}
                <span className="opacity-60 font-mono ml-1">{m.task_count}</span>
                {m.role !== 'member' && <span className="opacity-60 ml-1">({m.role})</span>}
              </span>
            ))}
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
          onAssign={assign}
          onUnassign={unassign}
          members={members}
        />
      )}

      {showProjects && (
        <ProjectManager
          projects={projects}
          onCreate={async (data) => { await createProject(data); }}
          onUpdate={async (slug, data) => { await updateProject(slug, data); }}
          onDelete={async (slug) => { await deleteProject(slug); }}
          onClose={() => { setShowProjects(false); reload(); }}
        />
      )}

      {showMembers && (
        <MemberManager
          members={members}
          projects={projects.map(p => ({ slug: p.slug, name: p.name }))}
          onCreate={async (project_slug, name, role) => { await createMember(project_slug, name, role); }}
          onUpdate={async (id, data) => { await updateMember(id, data); }}
          onDelete={async (id) => { await deleteMember(id); }}
          onClose={() => { setShowMembers(false); reloadMembers(); }}
        />
      )}

      <footer className="text-center py-3 text-xs text-slate-400 border-t border-slate-200 bg-white">
        Hubsys Ecosystem • Task Manager WebUI • czyta <code className="font-mono">~/.hubsys-tasks/tasks.db</code>
      </footer>
    </div>
  );
}
