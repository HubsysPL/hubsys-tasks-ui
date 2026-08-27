import { useState, useEffect } from 'react';
import { useTasks } from './hooks/useTasks';
import { api } from './api';
import { KanbanBoard } from './components/KanbanBoard';
import { TaskModal } from './components/TaskModal';
import { ProjectManager } from './components/ProjectManager';
import { MemberManager } from './components/MemberManager';
import { LoginGate } from './components/LoginGate';
import { Task, TaskStatus, getColorClasses } from './types';
import { ProjectSwitcher } from './components/ProjectSwitcher';
import { GlobalSearch } from './components/GlobalSearch';
import { ApiKeyManager } from './components/ApiKeyManager';
import { ApiDocsModal } from './components/ApiDocsModal';
import { formatMemberName } from './utils';

export default function App() {
  const {
    tasks, stats, projects, members, loading, error,
    user, authChecked, login, logout,
    projectFilter, setProjectFilter,
    reload, reloadProjects, reloadMembers,
    updateStatus, updateTask, createTask, deleteTask,
    assign, unassign,
    createSubtask, linkTask, unlinkTask, logTime, getTime,
    createProject, updateProject, deleteProject,
    createMember, updateMember, deleteMember,
    acceptInvitation, declineInvitation,
  } = useTasks();

  const [openTask, setOpenTask] = useState<Task | null>(null);
  const [isNewModal, setIsNewModal] = useState(false);
  const [showProjects, setShowProjects] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [showApiKeys, setShowApiKeys] = useState(false);
  const [showDocs, setShowDocs] = useState(false);
  const [pendingInvitations, setPendingInvitations] = useState<Array<{ id: number; project_slug: string; project_name: string; project_prefix: string; inviter_name: string | null; role: string; message: string | null }>>([]);

  // Global keyboard shortcuts (⌘K / Ctrl+K / / -> Global search)
  useEffect(() => {
    function onGlobalKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowSearch(prev => !prev);
      } else if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        setShowSearch(true);
      }
    }
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  useEffect(() => {
    if (!user) { setPendingInvitations([]); return; }
    api.invitations.myPending().then(setPendingInvitations).catch(() => setPendingInvitations([]));
  }, [user]);

  async function handleAcceptInvite(id: number) {
    await api.invitations.accept(id);
    setPendingInvitations(prev => prev.filter(i => i.id !== id));
    // Reload members
    reloadMembers();
  }

  async function handleDeclineInvite(id: number) {
    await api.invitations.decline(id);
    setPendingInvitations(prev => prev.filter(i => i.id !== id));
  }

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

  const filtered = !projectFilter
    ? tasks
    : projectFilter === 'null'
      ? tasks.filter(t => !t.project)
      : tasks.filter(t => t.project === projectFilter);
  const backlogCount = tasks.filter(t => !t.project).length;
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
            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden">
              <img src="/hubsys-logo.svg" alt="Hubsys Tasks" className="w-8 h-8 object-contain" />
            </div>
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
                <div className="relative" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => setUserMenuOpen(!userMenuOpen)}
                    className="flex items-center gap-2 bg-slate-100 hover:bg-slate-200/70 border border-slate-200 rounded-full pl-1 pr-2.5 py-1 transition"
                    title={formatMemberName(user.name)}
                  >
                    {user.avatar_url ? (
                      <img src={user.avatar_url} alt={formatMemberName(user.name)} className="w-7 h-7 rounded-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="w-7 h-7 rounded-full bg-blue-700 text-white text-xs font-black flex items-center justify-center">
                        {(formatMemberName(user.name) || '?')[0].toUpperCase()}
                      </span>
                    )}
                    <span className="text-xs font-bold text-slate-700 hidden sm:inline max-w-[140px] truncate">
                      {formatMemberName(user.name)}
                    </span>
                    <svg className={`w-3 h-3 text-slate-400 transition-transform ${userMenuOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" /></svg>
                  </button>

                  {userMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-30" onClick={() => setUserMenuOpen(false)} />
                      <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl py-2 z-40 text-xs">
                        <div className="px-3 py-2 border-b border-slate-100">
                          <div className="font-bold text-slate-900 truncate">{formatMemberName(user.name)}</div>
                          <div className="text-[10px] text-slate-500 font-mono truncate">{user.email}</div>
                        </div>
                        <div className="py-1">
                          <button onClick={() => { setShowProfile(true); setUserMenuOpen(false); }} className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700">
                            <span>👤</span><span>Mój profil</span>
                          </button>
                          <button onClick={() => { setShowProjects(true); setUserMenuOpen(false); }} className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700">
                            <span>📁</span><span>Projekty <span className="ml-auto text-[10px] text-slate-400">({projects.length})</span></span>
                          </button>
                          <button onClick={() => { setShowMembers(true); setUserMenuOpen(false); }} className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700">
                            <span>👥</span><span>Zespół <span className="ml-auto text-[10px] text-slate-400">({members.length})</span></span>
                          </button>
                          <button onClick={() => { setShowApiKeys(true); setUserMenuOpen(false); }} className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700">
                            <span>🔑</span><span>Klucze API i tokeny AI</span>
                          </button>
                          <button onClick={() => { setShowDocs(true); setUserMenuOpen(false); }} className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700">
                            <span>📚</span><span>Dokumentacja REST API</span>
                          </button>
                          <a
                            href="https://treska.xyz/zgloszenia/nowe?system=tasks"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full text-left px-3 py-2 hover:bg-amber-50 flex items-center gap-2.5 text-amber-700 font-bold"
                          >
                            <span>🐞</span><span>Zgłoś błąd / Sugestie ↗</span>
                          </a>
                        </div>
                        <div className="border-t border-slate-100 pt-1">
                          <button onClick={logout} className="w-full text-left px-3 py-2 hover:bg-rose-50 text-rose-700 flex items-center gap-2.5 font-bold">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                            <span>Wyloguj</span>
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <button onClick={login} className="btn-primary !py-1.5 !text-xs">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" /></svg>
                  <span className="hidden sm:inline">Zaloguj</span>
                </button>
              )
            )}
            {/* Quick Global Search Trigger (HUB-56) */}
            <button
              onClick={() => setShowSearch(true)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/70 border border-slate-200 text-slate-500 text-xs font-medium transition-all group cursor-pointer"
              title="Wyszukiwarka globalna (⌘K / Ctrl+K / /)"
            >
              <svg className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <span className="hidden sm:inline text-slate-500 group-hover:text-slate-700">Szukaj...</span>
              <kbd className="hidden md:inline font-mono text-[10px] bg-white px-1.5 py-0.2 rounded border border-slate-200 text-slate-400">
                ⌘K
              </kbd>
            </button>

            <ProjectSwitcher
              projects={projectsList}
              current={projectFilter}
              onChange={setProjectFilter}
              backlogCount={backlogCount}
            />
            <button onClick={reload} className="btn-ghost !p-2" title="Odśwież">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
            </button>
            <a
              href={`https://treska.xyz/zgloszenia/nowe?system=${projectFilter && projectFilter !== 'null' ? projectFilter : 'tasks'}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost !p-2 text-slate-500 hover:text-amber-600 transition-colors flex items-center justify-center"
              title="Zgłoś błąd / Sugestie (Centralny Bug Tracker na Portal Państwowy)"
            >
              <span className="text-sm leading-none">🐞</span>
            </a>
            <button onClick={openNew} className="btn-primary">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" /></svg>
              <span className="hidden sm:inline">Nowe zadanie</span>
            </button>
          </div>
        </div>
      </header>

      {/* Team members */}
      {members.length > 0 && (
        <div className="bg-white border-b border-slate-200">
          <div className="max-w-[1800px] mx-auto px-4 py-1.5 flex items-center gap-2 overflow-x-auto">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 shrink-0">Zespół:</span>
            {members.map(m => (
              <span key={m.id} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-xs bg-slate-50 text-slate-700 border border-slate-200 shrink-0">
                <span className="text-slate-400">👤</span>
                <span className="font-semibold text-slate-800">{formatMemberName(m.name)}</span>
                {m.role !== 'member' && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-200">
                    {m.role}
                  </span>
                )}
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                  {m.task_count ?? 0} zad.
                </span>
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
            projects={projectsList}
            onMove={(id, status) => updateStatus(id, status as TaskStatus)}
            onOpen={openExisting}
          />
        )}
      </main>

      {(openTask || isNewModal) && (
        <TaskModal
          task={openTask}
          isNew={isNewModal}
          defaultProject={projectFilter && projectFilter !== 'null' ? projectFilter : undefined}
          onClose={close}
          onSave={handleSave}
          onDelete={deleteTask}
          onAssign={assign}
          onUnassign={unassign}
          onCreateSubtask={createSubtask}
          onLinkTask={linkTask}
          onUnlinkTask={unlinkTask}
          onLogTime={logTime}
          onGetTime={getTime}
          members={members}
          projects={projectsList}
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

      {showProfile && user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowProfile(false)}>
          <div className="card w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-black">Profil</h2>
              <button onClick={() => setShowProfile(false)} className="btn-ghost !p-1.5">✕</button>
            </div>
            <div className="flex flex-col items-center text-center mb-4">
              {user.avatar_url ? (
                <img src={user.avatar_url} alt={formatMemberName(user.name)} className="w-24 h-24 rounded-full object-cover mb-3 ring-4 ring-blue-100" referrerPolicy="no-referrer" />
              ) : (
                <div className="w-24 h-24 rounded-full bg-gradient-to-br from-blue-700 to-violet-700 text-white text-3xl font-black flex items-center justify-center mb-3">
                  {(formatMemberName(user.name) || '?')[0].toUpperCase()}
                </div>
              )}
              <h3 className="text-lg font-bold">{formatMemberName(user.name)}</h3>
              {user.email && <p className="text-sm text-slate-600">{user.email}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 rounded-lg p-3" title="Twoja rola w systemie (lead = administrator, member = zwykły użytkownik)">
                <div className="text-slate-500 flex items-center gap-1">👤 Twoja rola</div>
                <div className="font-bold text-sm mt-1 capitalize">{user.role === 'lead' ? 'Administrator' : (user.role || 'Członek')}</div>
              </div>
              <div className="bg-slate-50 rounded-lg p-3" title="Twój unikalny identyfikator w systemie Hubsys WDO (do celów API i integracji)">
                <div className="text-slate-500 flex items-center gap-1">🆔 ID w WDO</div>
                <div className="font-bold text-sm mt-1 font-mono">{user.wdo_user_id || '—'}</div>
              </div>
              <div className="bg-slate-50 rounded-lg p-3" title="Jak się zalogowałeś do aplikacji">
                <div className="text-slate-500 flex items-center gap-1">🔑 Sposób logowania</div>
                <div className="font-bold text-sm mt-1">
                  {user.source === 'wdo-oauth' ? 'Przez Hubsys WDO' : 'Kluczem API'}
                </div>
              </div>
              <div className="bg-slate-50 rounded-lg p-3" title="Do kiedy ważne jest Twoje logowanie OAuth. Po wygaśnięciu zostaniesz automatycznie wylogowany i będziesz musiał zalogować się ponownie.">
                <div className="text-slate-500 flex items-center gap-1">⏱️ Sesja ważna do</div>
                <div className="font-bold text-sm mt-1">
                  {user.expires_at ? new Date(user.expires_at * 1000).toLocaleString('pl-PL', { year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'}
                </div>
              </div>
            </div>
            <button
              onClick={() => { setShowProfile(false); setShowApiKeys(true); }}
              className="w-full mt-3 py-2 px-3 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl text-xs font-bold text-amber-900 flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <span>🔑</span>
              <span>Zarządzaj kluczami API i tokenami AI</span>
            </button>

            <p className="text-xs text-slate-500 mt-4 text-center">
              Profil synchronizowany z Hubsys WDO. Zmiany personalizacji ustaw w{' '}
              <a href="https://wdo.hubsys.test/profile" target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
                WDO →
              </a>
            </p>
          </div>
        </div>
      )}

      {/* Pending invitations modal */}
      {pendingInvitations.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={() => {}}>
          <div className="card w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-black">📩 Zaproszenia ({pendingInvitations.length})</h2>
              <button onClick={() => setPendingInvitations([])} className="btn-ghost !p-1.5" title="Zamknij (zaproszenia pozostaną na serwerze)">✕</button>
            </div>
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {pendingInvitations.map(inv => (
                <div key={inv.id} className="p-3 bg-blue-50 rounded-lg border border-blue-200">
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div>
                      <div className="font-bold text-sm text-slate-900">
                        {inv.project_prefix} · {inv.project_name}
                      </div>
                      <div className="text-xs text-slate-600 mt-1">
                        od <strong>{inv.inviter_name || 'ktoś'}</strong> · rola: <span className="font-mono">{inv.role}</span>
                      </div>
                      {inv.message && (
                        <div className="text-xs text-slate-500 italic mt-1">"{inv.message}"</div>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-2 mt-2">
                    <button
                      onClick={() => handleAcceptInvite(inv.id)}
                      className="btn-primary !text-xs !py-1.5 flex-1"
                    >
                      ✓ Akceptuj
                    </button>
                    <button
                      onClick={() => handleDeclineInvite(inv.id)}
                      className="btn-ghost !text-xs !py-1.5 flex-1"
                    >
                      ✗ Odrzuć
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-4 text-center">
              Zaproszenia wygasają po 14 dniach.
            </p>
          </div>
        </div>
      )}

      {/* Global Search modal (HUB-56) */}
      <GlobalSearch
        isOpen={showSearch}
        onClose={() => setShowSearch(false)}
        tasks={tasks}
        projects={projectsList}
        members={members}
        onSelectTask={(t) => { openExisting(t); }}
        onSelectProject={(slug) => { setProjectFilter(slug); }}
      />

      {/* API Key / Token Manager modal (HUB-62) */}
      <ApiKeyManager
        isOpen={showApiKeys}
        onClose={() => setShowApiKeys(false)}
      />

      {/* API Documentation modal (HUB-72) */}
      <ApiDocsModal
        isOpen={showDocs}
        onClose={() => setShowDocs(false)}
      />

      <footer className="text-center py-3 text-xs text-slate-400 border-t border-slate-200 bg-white">
        Hubsys Ecosystem • Task Manager WebUI • czyta <code className="font-mono">~/.hubsys-tasks/tasks.db</code>
      </footer>
    </div>
  );
}
