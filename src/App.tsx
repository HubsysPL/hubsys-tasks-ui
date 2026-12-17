import { useState, useEffect, useMemo } from 'react';
import { useTasks } from './hooks/useTasks';
import { api } from './api';
import { KanbanBoard } from './components/KanbanBoard';
import { TaskModal } from './components/TaskModal';
import { ProjectManager } from './components/ProjectManager';
import { MemberManager } from './components/MemberManager';
import { LoginGate } from './components/LoginGate';
import { Task, TaskStatus, Project, TeamMember, getColorClasses, STATUS_META, PRIORITY_META } from './types';
import { renderInlineMd } from './components/TaskCard';
import { ProjectSwitcher } from './components/ProjectSwitcher';
import { GlobalSearch } from './components/GlobalSearch';
import { ApiKeyManager } from './components/ApiKeyManager';
import { ApiDocsModal } from './components/ApiDocsModal';
import { ClientPortal } from './components/ClientPortal';
import { ProjectShareModal } from './components/ProjectShareModal';
import { formatMemberName, parseDeadline } from './utils';

function getShareTokenFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname;
  const match = path.match(/^\/share\/([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  try {
    const url = new URL(window.location.href);
    return url.searchParams.get('share');
  } catch {
    return null;
  }
}

export default function App() {
  const shareToken = getShareTokenFromUrl();
  if (shareToken) {
    return <ClientPortal token={shareToken} />;
  }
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
  const [sharingProject, setSharingProject] = useState<Project | null>(null);
  const [pendingInvitations, setPendingInvitations] = useState<Array<{ id: number; project_slug: string; project_name: string; project_prefix: string; inviter_name: string | null; role: string; message: string | null }>>([]);
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
  const [quickPriority, setQuickPriority] = useState<string>('all');
  const [quickAssignee, setQuickAssignee] = useState<string>('all');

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

  const filtered = useMemo(() => {
    let list = !projectFilter
      ? tasks
      : projectFilter === 'null'
        ? tasks.filter(t => !t.project)
        : tasks.filter(t => t.project === projectFilter);
    if (quickPriority !== 'all') {
      list = list.filter(t => t.priority === quickPriority);
    }
    if (quickAssignee !== 'all') {
      list = list.filter(t => 
        (t.assignees && t.assignees.some(a => formatMemberName(a.name) === quickAssignee)) ||
        (t.assignee && formatMemberName(t.assignee) === quickAssignee)
      );
    }
    return list;
  }, [tasks, projectFilter, quickPriority, quickAssignee]);
  const backlogCount = tasks.filter(t => !t.project).length;
  const done = stats?.by_status.DONE || 0;
  const progressPct = stats && stats.total > 0 ? Math.round((done / stats.total) * 100) : 0;

  // Widoczni członkowie zespołu (HUB-226):
  // 1. Jeśli wybrano projekt: tylko członkowie przypisani do tego projektu lub z zadaniami w tym projekcie
  // 2. Jeśli "Wszystkie projekty": deduplikacja po nazwisku, zsumowane zadania i najwyższa rola (lead > member)
  const visibleMembers: TeamMember[] = useMemo(() => {
    if (projectFilter && projectFilter !== 'null') {
      const projMembers = members.filter(m => m.project_slug === projectFilter);
      // Przelicz zadania członków tylko dla wybranego projektu
      return projMembers.map(m => {
        const cleanName = formatMemberName(m.name);
        const taskCount = filtered.filter(t => t.assignees?.some(a => formatMemberName(a.name) === cleanName) || (t.assignee && formatMemberName(t.assignee) === cleanName)).length;
        return { ...m, task_count: taskCount };
      });
    }

    // Widok globalny ("Wszystkie projekty"): unifikacja i deduplikacja po nazwisku
    const map = new Map<string, TeamMember>();
    for (const m of members) {
      const clean = formatMemberName(m.name);
      if (!map.has(clean)) {
        map.set(clean, { ...m, name: clean });
      } else {
        const existing = map.get(clean)!;
        // Wyższa rola ma priorytet (np. lead nad member)
        if (m.role === 'lead' || existing.role !== 'lead') {
          existing.role = m.role;
        }
      }
    }

    // Policz realne unikalne zadania per osoba na aktualnej liście zadań
    return Array.from(map.values()).map(m => {
      const cleanName = formatMemberName(m.name);
      const taskCount = tasks.filter(t => t.assignees?.some(a => formatMemberName(a.name) === cleanName) || (t.assignee && formatMemberName(t.assignee) === cleanName)).length;
      return { ...m, task_count: taskCount };
    });
  }, [members, projectFilter, filtered, tasks]);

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
        <div className="max-w-[1800px] mx-auto px-4 py-2.5 flex items-center justify-between gap-4">
          {/* Left: Brand + Breadcrumbs + Project Switcher */}
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shadow-xs">
                <img src="/hubsys-logo.svg" alt="Hubsys Tasks" className="w-7 h-7 object-contain" />
              </div>
              <div className="hidden sm:block">
                <h1 className="text-base font-black tracking-tight text-slate-900 leading-none">Hubsys Tasks</h1>
                <p className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase mt-0.5">Ecosystem Manager</p>
              </div>
            </div>

            <span className="text-slate-300 font-light text-lg select-none hidden sm:inline">/</span>

            <div className="flex items-center gap-1.5 min-w-0">
              <ProjectSwitcher
                projects={projectsList}
                current={projectFilter}
                onChange={setProjectFilter}
                backlogCount={backlogCount}
              />

              {projectFilter && projectFilter !== 'null' && (
                <button
                  onClick={() => {
                    const p = projects.find(proj => proj.slug === projectFilter);
                    if (p) setSharingProject(p);
                  }}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 border border-transparent hover:border-indigo-100 transition-colors shrink-0"
                  title="Udostępnij podgląd projektu dla klienta (link RODO)"
                >
                  <span className="text-sm">🔗</span>
                </button>
              )}
            </div>
          </div>

          {/* Center: Global Search Input (Linear-style) */}
          <div className="flex-1 max-w-md mx-2 hidden md:block">
            <button
              onClick={() => setShowSearch(true)}
              className="w-full flex items-center justify-between px-3.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 hover:border-slate-300 text-slate-400 text-xs font-medium transition-all group cursor-pointer shadow-xs"
              title="Wyszukiwarka globalna (⌘K / Ctrl+K / /)"
            >
              <div className="flex items-center gap-2">
                <svg className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <span className="text-slate-500 group-hover:text-slate-700">Szukaj zadań, projektów, osób...</span>
              </div>
              <kbd className="font-mono text-[10px] bg-white px-1.5 py-0.5 rounded border border-slate-200 text-slate-400 shadow-2xs">
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Right: Progress Summary + Mobile Search + Reload + New Task + User Profile */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Mobile search trigger */}
            <button
              onClick={() => setShowSearch(true)}
              className="md:hidden p-2 rounded-xl text-slate-500 hover:bg-slate-100 border border-slate-200 transition"
              title="Szukaj..."
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>

            {/* Compact Progress Pill */}
            {stats && stats.total > 0 && (
              <div className="hidden lg:flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700">
                <span className="text-slate-400 text-[11px] font-bold uppercase tracking-wider">Postęp</span>
                <div className="w-20 h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${progressPct}%` }} />
                </div>
                <span className="font-mono text-emerald-600 font-bold">{done}/{stats.total}</span>
                <span className="text-slate-400 text-[10px]">({progressPct}%)</span>
              </div>
            )}

            {/* Sprint / Project Deadline countdown badge */}
            {(() => {
              const activeProj = projectFilter && projectFilter !== 'null' ? projects.find(p => p.slug === projectFilter) : null;
              const deadline = activeProj?.sprint_deadline;
              if (!deadline) return null;
              const dl = parseDeadline(deadline);
              if (!dl) return null;
              const badgeCls = dl.isOverdue 
                ? 'bg-rose-50 border-rose-200 text-rose-800 animate-pulse'
                : dl.isUrgent
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-indigo-50 border-indigo-200 text-indigo-800';
              return (
                <div className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold ${badgeCls}`} title={`Koniec sprintu: ${dl.formattedDate}`}>
                  <span className="text-sm">⏳</span>
                  <div className="flex flex-col">
                    <span className="text-[10px] uppercase font-black tracking-wider opacity-75">Sprint Deadline</span>
                    <span className="font-bold">{dl.label}</span>
                  </div>
                </div>
              );
            })()}

            {/* Reload button */}
            <button
              onClick={reload}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition"
              title="Odśwież zadania"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>

            {/* New Task CTA Button */}
            <button
              onClick={openNew}
              className="btn-primary !py-1.5 !px-3.5 !text-xs flex items-center gap-1.5 shadow-sm"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
              </svg>
              <span className="hidden sm:inline font-bold">Nowe zadanie</span>
            </button>

            {/* User Profile / Menu */}
            {authChecked && (
              user ? (
                <div className="relative" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => setUserMenuOpen(!userMenuOpen)}
                    className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-full p-0.5 sm:pr-2 transition"
                    title={formatMemberName(user.name)}
                  >
                    {user.avatar_url ? (
                      <img src={user.avatar_url} alt={formatMemberName(user.name)} className="w-7 h-7 rounded-full object-cover" referrerPolicy="no-referrer" />
                    ) : (
                      <span className="w-7 h-7 rounded-full bg-blue-700 text-white text-xs font-black flex items-center justify-center">
                        {(formatMemberName(user.name) || '?')[0].toUpperCase()}
                      </span>
                    )}
                    <svg className={`w-3 h-3 text-slate-500 transition-transform mr-1 hidden sm:block ${userMenuOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {userMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-30" onClick={() => setUserMenuOpen(false)} />
                      <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-2xl py-2 z-40 text-xs">
                        <div className="px-3.5 py-2.5 border-b border-slate-100">
                          <div className="font-bold text-slate-900 truncate">{formatMemberName(user.name)}</div>
                          <div className="text-[10px] text-slate-500 font-mono truncate">{user.email}</div>
                        </div>
                        <div className="py-1">
                          <button onClick={() => { setShowProfile(true); setUserMenuOpen(false); }} className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium">
                            <span>👤</span><span>Mój profil</span>
                          </button>
                          <button onClick={() => { setShowProjects(true); setUserMenuOpen(false); }} className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium">
                            <span>📁</span><span>Projekty <span className="ml-auto text-[10px] text-slate-400">({projects.length})</span></span>
                          </button>
                          <button onClick={() => { setShowMembers(true); setUserMenuOpen(false); }} className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium">
                            <span>👥</span><span>Zespół <span className="ml-auto text-[10px] text-slate-400">({members.length})</span></span>
                          </button>
                          <button onClick={() => { setShowApiKeys(true); setUserMenuOpen(false); }} className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium">
                            <span>🔑</span><span>Klucze API i tokeny AI</span>
                          </button>
                          <button onClick={() => { setShowDocs(true); setUserMenuOpen(false); }} className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium">
                            <span>📚</span><span>Dokumentacja REST API</span>
                          </button>
                          <a
                            href="https://treska.xyz/zgloszenia/nowe?system=tasks"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full text-left px-3.5 py-2 hover:bg-amber-50 flex items-center gap-2.5 text-amber-700 font-bold"
                          >
                            <span>🐞</span><span>Zgłoś błąd / Sugestie ↗</span>
                          </a>
                        </div>
                        <div className="border-t border-slate-100 pt-1">
                          <button onClick={logout} className="w-full text-left px-3.5 py-2 hover:bg-rose-50 text-rose-700 flex items-center gap-2.5 font-bold">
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
          </div>
        </div>
      </header>

      {/* Team members (HUB-226: Deduplicated and filtered by project) */}
      {visibleMembers.length > 0 && (
        <div className="bg-white border-b border-slate-200">
          <div className="max-w-[1800px] mx-auto px-4 py-1.5 flex items-center gap-2 overflow-x-auto">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 shrink-0">Zespół:</span>
            {visibleMembers.map(m => (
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

      {/* Jira-like Control Toolbar: View Switcher (Board vs List) & Quick Filters */}
      <div className="bg-white border-b border-slate-200">
        <div className="max-w-[1800px] mx-auto px-4 py-2 flex items-center justify-between gap-4 flex-wrap">
          {/* Left: View Mode Switcher (Tab buttons) */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setViewMode('board')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'board'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>📋 Tablica Kanban</span>
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'list'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>📑 Lista / Backlog</span>
            </button>
          </div>

          {/* Right: Quick Jira Filters (Priority, Assignee, Counter) */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Filtruj:</span>
            <select
              value={quickPriority}
              onChange={(e) => setQuickPriority(e.target.value)}
              className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 focus:outline-hidden focus:border-blue-500"
            >
              <option value="all">Wszystkie priorytety</option>
              <option value="CRITICAL">🔴 P1 PILNE</option>
              <option value="HIGH">🟠 P2 WYSOKI</option>
              <option value="MEDIUM">🟡 P3 ŚREDNI</option>
              <option value="LOW">⚪ P4 NISKI</option>
            </select>

            <select
              value={quickAssignee}
              onChange={(e) => setQuickAssignee(e.target.value)}
              className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 focus:outline-hidden focus:border-blue-500"
            >
              <option value="all">Wszyscy przypisani</option>
              {visibleMembers.map((m) => (
                <option key={m.id} value={formatMemberName(m.name)}>
                  👤 {formatMemberName(m.name)}
                </option>
              ))}
            </select>

            {(quickPriority !== 'all' || quickAssignee !== 'all') && (
              <button
                onClick={() => {
                  setQuickPriority('all');
                  setQuickAssignee('all');
                }}
                className="text-xs text-rose-600 hover:text-rose-800 font-bold ml-1 hover:underline cursor-pointer"
              >
                Wyczyść filtry
              </button>
            )}

            <span className="text-xs font-mono font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
              {filtered.length} zadań
            </span>
          </div>
        </div>
      </div>

      {/* Board or Jira List View */}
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
        ) : viewMode === 'board' ? (
          <KanbanBoard
            tasks={filtered}
            projects={projectsList}
            onMove={(id, status) => updateStatus(id, status as TaskStatus)}
            onOpen={openExisting}
          />
        ) : (
          /* Jira-style Interactive List View */
          <div className="card bg-white border border-slate-200 shadow-sm rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-bold">
                  <tr>
                    <th className="py-3 px-4 w-28">ID</th>
                    <th className="py-3 px-4 w-28">Projekt</th>
                    <th className="py-3 px-4">Tytuł zadania</th>
                    <th className="py-3 px-4 w-32">Status</th>
                    <th className="py-3 px-4 w-28">Priorytet</th>
                    <th className="py-3 px-4 w-40">Termin / Deadline</th>
                    <th className="py-3 px-4 w-36">Przypisani</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400 font-medium">
                        Brak zadań spełniających kryteria
                      </td>
                    </tr>
                  ) : (
                    filtered.map((t) => {
                      const p = projects.find((proj) => proj.slug === t.project);
                      const pColor = getColorClasses(p?.color || 'slate').active;
                      const dl = parseDeadline(t.due_date);
                      return (
                        <tr
                          key={t.id}
                          onClick={() => openExisting(t)}
                          className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4 font-mono font-bold text-slate-700">
                            {t.id}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`badge ${pColor}`}>{t.project}</span>
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900 text-sm">
                            <div className="flex items-center gap-2">
                              {t.parent_id && <span className="text-slate-400 text-xs" title={`Subtask: ${t.parent_id}`}>↳</span>}
                              <span dangerouslySetInnerHTML={{ __html: renderInlineMd(t.title) }} />
                            </div>
                            {t.tags && (
                              <div className="flex gap-1 mt-1">
                                {t.tags.split(',').map((tag) => (
                                  <span key={tag} className="text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.2 rounded font-mono">
                                    #{tag.trim()}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`badge ${STATUS_META[t.status]?.color} bg-slate-100 border border-slate-200`}>
                              <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${STATUS_META[t.status]?.dot}`} />
                              {STATUS_META[t.status]?.label || t.status}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span className={`badge ${PRIORITY_META[t.priority]?.badge}`}>
                              {PRIORITY_META[t.priority]?.label || t.priority}
                            </span>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {dl ? (
                              <span className={`badge ${dl.isOverdue ? 'bg-rose-100 text-rose-800 border-rose-300 font-bold' : dl.isUrgent ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
                                📅 {dl.label}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {t.assignees && t.assignees.length > 0 ? (
                              <div className="flex items-center gap-1 flex-wrap">
                                {t.assignees.map((a) => (
                                  <span key={a.id} className="text-[11px] font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                                    {formatMemberName(a.name)}
                                  </span>
                                ))}
                              </div>
                            ) : t.assignee ? (
                              <span className="text-[11px] font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                                {formatMemberName(t.assignee)}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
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
          onAssign={async (id, member) => {
            const updated = await assign(id, member);
            setOpenTask(prev => prev && prev.id === id ? { ...prev, ...updated } : updated);
            return updated;
          }}
          onUnassign={async (id, memberId) => {
            const updated = await unassign(id, memberId);
            setOpenTask(prev => prev && prev.id === id ? { ...prev, ...updated } : updated);
            return updated;
          }}
          onCreateSubtask={createSubtask}
          onLinkTask={linkTask}
          onUnlinkTask={unlinkTask}
          onLogTime={logTime}
          onGetTime={getTime}
          members={members}
          projects={projectsList}
          currentUser={user}
        />
      )}

      {showProjects && (
        <ProjectManager
          projects={projects}
          onCreate={async (data) => { await createProject(data); }}
          onUpdate={async (slug, data) => { await updateProject(slug, data); }}
          onDelete={async (slug) => { await deleteProject(slug); }}
          onShare={(p) => { setShowProjects(false); setSharingProject(p); }}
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

      {/* Project Share modal for Client Portal (FLW-19) */}
      {sharingProject && (
        <ProjectShareModal
          project={sharingProject}
          onClose={() => setSharingProject(null)}
        />
      )}

      <footer className="text-center py-3 text-xs text-slate-400 border-t border-slate-200 bg-white">
        Hubsys Ecosystem • Task Manager WebUI • czyta <code className="font-mono">~/.hubsys-tasks/tasks.db</code>
      </footer>
    </div>
  );
}
