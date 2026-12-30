import { useState, useEffect, FormEvent } from 'react';
import { AuthUser, OrganizationSummary, Project } from '../../types';
import { formatMemberName } from '../../utils';
import { ProjectSwitcher } from '../ProjectSwitcher';
import { UserAvatar } from '../common/UserAvatar';

const ROLE_LABELS: Record<string, string> = {
  owner: 'Właściciel',
  admin: 'Admin',
  member: 'Członek',
  viewer: 'Podgląd',
};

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
  onProjectChange: (slug: string) => void;
  onCreateProject?: () => void;
  onOpenSearch: () => void;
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
  onProjectChange,
  onCreateProject,
  onOpenSearch,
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
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [newOrgName, setNewOrgName] = useState('');
  const [submittingOrg, setSubmittingOrg] = useState(false);
  const [orgError, setOrgError] = useState<string | null>(null);

  function closeUserMenu() {
    setUserMenuOpen(false);
    setCreatingOrg(false);
    setNewOrgName('');
    setOrgError(null);
  }

  useEffect(() => {
    if (!userMenuOpen) return;
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        closeUserMenu();
      }
    }
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [userMenuOpen]);

  async function handleCreateOrg(e: FormEvent) {
    e.preventDefault();
    const trimmed = newOrgName.trim();
    if (!trimmed) return;
    setSubmittingOrg(true);
    setOrgError(null);
    try {
      await onCreateOrganization(trimmed);
      closeUserMenu();
    } catch (err: unknown) {
      setOrgError(err instanceof Error ? err.message : 'Nie udało się utworzyć organizacji');
    } finally {
      setSubmittingOrg(false);
    }
  }

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
      <div className="max-w-[1800px] mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-8 h-8 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden shadow-xs">
              <img src="/hubsys-logo.svg" alt="Hubsys Tasks" className="w-6 h-6 object-contain" />
            </div>
            <h1 className="hidden sm:block text-sm font-black tracking-tight text-slate-900 leading-none">
              Hubsys Tasks
            </h1>
          </div>

          <span className="text-slate-300 font-light text-lg select-none hidden sm:inline">/</span>

          <div className="min-w-0">
            <ProjectSwitcher
              projects={projectsList}
              current={projectFilter}
              onChange={onProjectChange}
              backlogCount={backlogCount}
              canWrite={canWrite}
              onCreateProject={onCreateProject}
            />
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
                  onClick={() => (userMenuOpen ? closeUserMenu() : setUserMenuOpen(true))}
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
                    <div className="fixed inset-0 z-30" onClick={closeUserMenu} />
                    <div
                      className="absolute right-0 top-full mt-2 w-72 max-h-[85vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-2xl py-2 z-40 text-xs"
                      onClick={e => e.stopPropagation()}
                    >
                      <div className="px-3.5 py-2.5 border-b border-slate-100">
                        <div className="font-bold text-slate-900 truncate">{formatMemberName(user.name)}</div>
                        {user.email && <div className="text-[10px] text-slate-500 font-mono truncate">{user.email}</div>}
                      </div>

                      {organizations.length > 0 && (
                        <div className="border-b border-slate-100">
                          <div className="px-3.5 pt-2.5 pb-1.5 flex items-center justify-between">
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                              Organizacje
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">{organizations.length}</span>
                          </div>

                          <div className="max-h-44 overflow-y-auto py-0.5">
                            {organizations.map(org => {
                              const selected = activeOrganization?.id === org.id;
                              return (
                                <button
                                  key={org.id}
                                  type="button"
                                  onClick={() => {
                                    onSelectOrganization(org.id);
                                    closeUserMenu();
                                  }}
                                  className={`w-full text-left px-3.5 py-1.5 flex items-center justify-between gap-2 transition-colors ${
                                    selected
                                      ? 'bg-indigo-50 text-indigo-800 font-bold'
                                      : 'text-slate-700 hover:bg-slate-50 font-medium'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`w-2 h-2 rounded-full shrink-0 ${
                                        selected ? 'bg-indigo-600' : 'bg-slate-300'
                                      }`}
                                    />
                                    <span className="truncate">{org.name}</span>
                                    {org.is_personal && (
                                      <span className="text-[9px] uppercase px-1 py-0.5 rounded bg-slate-100 text-slate-500 font-bold shrink-0">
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

                          <div className="px-2.5 py-2 bg-slate-50/70 border-t border-slate-100/80">
                            {creatingOrg ? (
                              <form onSubmit={handleCreateOrg} className="space-y-2">
                                {orgError && (
                                  <p className="text-[11px] text-rose-600 font-semibold">{orgError}</p>
                                )}
                                <input
                                  type="text"
                                  value={newOrgName}
                                  onChange={e => setNewOrgName(e.target.value)}
                                  placeholder="Nazwa organizacji..."
                                  className="input !py-1.5 text-xs"
                                  autoFocus
                                  required
                                />
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCreatingOrg(false);
                                      setNewOrgName('');
                                      setOrgError(null);
                                    }}
                                    className="btn-ghost !py-1 !px-2 !text-xs"
                                  >
                                    Anuluj
                                  </button>
                                  <button
                                    type="submit"
                                    disabled={submittingOrg || !newOrgName.trim()}
                                    className="btn-primary !py-1 !px-2.5 !text-xs"
                                  >
                                    {submittingOrg ? 'Tworzenie...' : 'Utwórz'}
                                  </button>
                                </div>
                              </form>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setCreatingOrg(true)}
                                className="w-full text-left px-2 py-1 rounded-lg text-indigo-700 hover:bg-indigo-100/70 font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <span>＋</span>
                                <span>Nowa organizacja</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      <div className="py-1">
                        <button
                          type="button"
                          onClick={() => { onOpenProfile(); closeUserMenu(); }}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium"
                        >
                          <span>👤</span><span>Mój profil i tożsamości</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { onOpenNotifications(); closeUserMenu(); }}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium"
                        >
                          <span>🔔</span><span>Powiadomienia Hubsys Flow</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { onOpenProjects(); closeUserMenu(); }}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium"
                        >
                          <span>📁</span><span>Projekty</span>
                          <span className="ml-auto text-[10px] text-slate-400 font-mono">({projects.length})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { onOpenMembers(); closeUserMenu(); }}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium"
                        >
                          <span>👥</span><span>Zespół</span>
                          <span className="ml-auto text-[10px] text-slate-400 font-mono">({membersCount})</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { onOpenApiKeys(); closeUserMenu(); }}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium"
                        >
                          <span>🔑</span><span>Klucze API i tokeny AI</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { onOpenDocs(); closeUserMenu(); }}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium"
                        >
                          <span>📚</span><span>Dokumentacja REST API</span>
                        </button>
                        <a
                          href="https://docs.hubsys.pl/tasks/introduction"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={closeUserMenu}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2.5 text-slate-700 font-medium"
                        >
                          <span>📖</span><span>Baza wiedzy (docs.hubsys.pl)</span>
                          <span className="ml-auto text-[10px] text-slate-400">↗</span>
                        </a>
                      </div>
                      <div className="border-t border-slate-100 pt-1">
                        <button
                          type="button"
                          onClick={() => { closeUserMenu(); onLogout(); }}
                          className="w-full text-left px-3.5 py-2 hover:bg-rose-50 text-rose-700 flex items-center gap-2.5 font-bold"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                          </svg>
                          <span>Wyloguj</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button type="button" onClick={onLogin} className="btn-primary !py-1.5 !text-xs">
                <span>Zaloguj</span>
              </button>
            )
          )}
        </div>
      </div>
    </header>
  );
}
