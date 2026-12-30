import { useState } from 'react';
import { AuthUser, OrganizationSummary, Project, Stats } from '../../types';
import { formatMemberName, parseDeadline } from '../../utils';
import { OrganizationSwitcher } from '../OrganizationSwitcher';
import { ProjectSwitcher } from '../ProjectSwitcher';
import { UserAvatar } from '../common/UserAvatar';

interface Props {
  user: AuthUser | null;
  authChecked: boolean;
  canWrite: boolean;
  organizations: OrganizationSummary[];
  activeOrganization: OrganizationSummary | null;
  onSelectOrganization: (orgId: string) => void;
  onCreateOrganization: (name: string) => Promise<unknown>;
  projects: Project[];
  projectsList: Project[];
  projectFilter: string;
  backlogCount: number;
  membersCount: number;
  stats: Stats | null;
  onProjectChange: (slug: string) => void;
  onShareProject: (project: Project) => void;
  onOpenSearch: () => void;
  onReload: () => void;
  onNewTask: () => void;
  onOpenProfile: () => void;
  onOpenNotifications: () => void;
  onOpenProjects: () => void;
  onOpenMembers: () => void;
  onOpenApiKeys: () => void;
  onOpenDocs: () => void;
  onLogin: () => void;
  onLogout: () => void;
}

export function AppHeader({
  user,
  authChecked,
  canWrite,
  organizations,
  activeOrganization,
  onSelectOrganization,
  onCreateOrganization,
  projects,
  projectsList,
  projectFilter,
  backlogCount,
  membersCount,
  stats,
  onProjectChange,
  onShareProject,
  onOpenSearch,
  onReload,
  onNewTask,
  onOpenProfile,
  onOpenNotifications,
  onOpenProjects,
  onOpenMembers,
  onOpenApiKeys,
  onOpenDocs,
  onLogin,
  onLogout,
}: Props) {
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const done = stats?.by_status.DONE || 0;
  const progressPct = stats && stats.total > 0 ? Math.round((done / stats.total) * 100) : 0;

  const activeProj = projectFilter && projectFilter !== 'null'
    ? projects.find(p => p.slug === projectFilter) ?? null
    : null;
  const sprintDeadline = activeProj?.sprint_deadline ? parseDeadline(activeProj.sprint_deadline) : null;

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
      <div className="max-w-[1800px] mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shadow-xs">
              <img src="/hubsys-logo.svg" alt="Hubsys Tasks" className="w-7 h-7 object-contain" />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-base font-black tracking-tight text-slate-900 leading-none">Hubsys Tasks</h1>
              <p className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase mt-0.5">Ecosystem Manager</p>
            </div>
          </div>

          {organizations.length > 0 && (
            <>
              <span className="text-slate-300 font-light text-lg select-none hidden sm:inline">/</span>
              <OrganizationSwitcher
                organizations={organizations}
                activeOrganization={activeOrganization}
                onSelect={onSelectOrganization}
                onCreate={onCreateOrganization}
              />
            </>
          )}

          <span className="text-slate-300 font-light text-lg select-none hidden sm:inline">/</span>

          <div className="flex items-center gap-1.5 min-w-0">
            <ProjectSwitcher
              projects={projectsList}
              current={projectFilter}
              onChange={onProjectChange}
              backlogCount={backlogCount}
            />

            {activeProj && (
              <button
                type="button"
                onClick={() => onShareProject(activeProj)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 border border-transparent hover:border-indigo-100 transition-colors shrink-0"
                title="Udostępnij podgląd projektu dla klienta (link RODO)"
              >
                <span className="text-sm">🔗</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 max-w-md mx-2 hidden md:block">
          <button
            type="button"
            onClick={onOpenSearch}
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

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            className="md:hidden p-2 rounded-xl text-slate-500 hover:bg-slate-100 border border-slate-200 transition"
            title="Szukaj..."
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          </button>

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

          {sprintDeadline && (
            <div
              className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                sprintDeadline.isOverdue
                  ? 'bg-rose-50 border-rose-200 text-rose-800 animate-pulse'
                  : sprintDeadline.isUrgent
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-800'
              }`}
              title={`Koniec sprintu: ${sprintDeadline.formattedDate}`}
            >
              <span className="text-sm">⏳</span>
              <div className="flex flex-col">
                <span className="text-[10px] uppercase font-black tracking-wider opacity-75">Sprint Deadline</span>
                <span className="font-bold">{sprintDeadline.label}</span>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onReload}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 border border-transparent hover:border-slate-200 transition"
            title="Odśwież zadania"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>

          {canWrite && (
            <button
              type="button"
              onClick={onNewTask}
              className="btn-primary !py-1.5 !px-3.5 !text-xs flex items-center gap-1.5 shadow-sm"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
              </svg>
              <span className="hidden sm:inline font-bold">Nowe zadanie</span>
            </button>
          )}

          {authChecked && (
            user ? (
              <div className="relative" onClick={e => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setUserMenuOpen(v => !v)}
                  className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-full p-0.5 sm:pr-2 transition"
                  title={formatMemberName(user.name)}
                >
                  <UserAvatar name={user.name} avatarUrl={user.avatar_url} size="sm" />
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
                        {user.email && <div className="text-[10px] text-slate-500 font-mono truncate">{user.email}</div>}
                      </div>
                      <div className="py-1">
                        <button type="button" onClick={() => { onOpenProfile(); setUserMenuOpen(false); }} className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium">
                          <span>👤</span><span>Mój profil i tożsamości</span>
                        </button>
                        <button type="button" onClick={() => { onOpenNotifications(); setUserMenuOpen(false); }} className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium">
                          <span>🔔</span><span>Powiadomienia Hubsys Flow</span>
                        </button>
                        <button type="button" onClick={() => { onOpenProjects(); setUserMenuOpen(false); }} className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium">
                          <span>📁</span><span>Projekty <span className="ml-auto text-[10px] text-slate-400">({projects.length})</span></span>
                        </button>
                        <button type="button" onClick={() => { onOpenMembers(); setUserMenuOpen(false); }} className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium">
                          <span>👥</span><span>Zespół <span className="ml-auto text-[10px] text-slate-400">({membersCount})</span></span>
                        </button>
                        <button type="button" onClick={() => { onOpenApiKeys(); setUserMenuOpen(false); }} className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium">
                          <span>🔑</span><span>Klucze API i tokeny AI</span>
                        </button>
                        <button type="button" onClick={() => { onOpenDocs(); setUserMenuOpen(false); }} className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium">
                          <span>📚</span><span>Dokumentacja REST API</span>
                        </button>
                        <a
                          href="https://docs.hubsys.pl/tasks/introduction"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setUserMenuOpen(false)}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium"
                        >
                          <span>📖</span><span>Baza wiedzy (docs.hubsys.pl)</span><span className="ml-auto text-[10px] text-slate-400">↗</span>
                        </a>
                      </div>
                      <div className="border-t border-slate-100 pt-1">
                        <button type="button" onClick={() => { setUserMenuOpen(false); onLogout(); }} className="w-full text-left px-3.5 py-2 hover:bg-rose-50 text-rose-700 flex items-center gap-2.5 font-bold">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                          <span>Wyloguj</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button type="button" onClick={onLogin} className="btn-primary !py-1.5 !text-xs">
                <span className="hidden sm:inline">Zaloguj</span>
              </button>
            )
          )}
        </div>
      </div>
    </header>
  );
}
