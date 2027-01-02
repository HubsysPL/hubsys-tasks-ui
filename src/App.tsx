import { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import { useAuth } from './hooks/useAuth';
import { useTasks } from './hooks/useTasks';
import { api } from './api';
import { Task, TaskStatus, Project, TeamMember, PendingInvitation } from './types';
import { formatMemberName } from './utils';
import { KanbanBoard } from './components/KanbanBoard';
import { TaskModal } from './components/TaskModal';
import { ProjectManager } from './components/ProjectManager';
import { MemberManager } from './components/MemberManager';
import { LoginGate } from './components/LoginGate';
import { GlobalSearch } from './components/GlobalSearch';
import { ApiKeyManager } from './components/ApiKeyManager';
import { ApiDocsModal } from './components/ApiDocsModal';
import { ClientPortal } from './components/ClientPortal';
import { ProjectShareModal } from './components/ProjectShareModal';
import { AppHeader } from './components/layout/AppHeader';
import { TeamMembersBar } from './components/layout/TeamMembersBar';
import { BoardToolbar, WorkspaceViewMode } from './components/layout/BoardToolbar';
import { TaskListView } from './components/board/TaskListView';
import { BacklogSprintView } from './components/board/BacklogSprintView';
import { ProjectSummaryView } from './components/board/ProjectSummaryView';
import { UserProfileModal } from './components/modals/UserProfileModal';
import { FlowNotificationsModal } from './components/modals/FlowNotificationsModal';
import { PendingInvitationsModal } from './components/modals/PendingInvitationsModal';
import { ProjectWizardModal } from './components/modals/ProjectWizardModal';

const LandingPage = lazy(() => import('./components/landing/LandingPage'));

function getShareTokenFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/share\/([a-zA-Z0-9_-]+)/);
  if (match) return match[1];
  try {
    return new URL(window.location.href).searchParams.get('share');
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
    user,
    authConfig,
    authChecked,
    authError,
    isOpenMode,
    organizations,
    activeOrgId,
    activeOrganization,
    canWrite,
    canManage,
    login,
    logout,
    refreshAuth,
    switchOrganization,
    createOrganization,
  } = useAuth();

  const canLoadWorkspace = authChecked && (Boolean(user) || isOpenMode);

  const {
    tasks, sprints, stats, projects, members, orgMembers, loading, error,
    projectFilter, setProjectFilter,
    reload, reloadMembers,
    updateStatus, updateTask, reorderTasks, createTask, deleteTask,
    createSprint, updateSprint, startSprint, completeSprint, deleteSprint,
    assign, unassign,
    createSubtask, linkTask, unlinkTask, logTime, getTime,
    createProject, updateProject, deleteProject,
    createMember, updateMember, deleteMember,
  } = useTasks(activeOrgId, canLoadWorkspace);

  const [openTask, setOpenTask] = useState<Task | null>(null);
  const [isNewModal, setIsNewModal] = useState(false);
  const [deepLinkError, setDeepLinkError] = useState<string | null>(null);
  const [showProjects, setShowProjects] = useState(false);
  const [showProjectWizard, setShowProjectWizard] = useState(false);
  const [showMembers, setShowMembers] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showApiKeys, setShowApiKeys] = useState(false);
  const [showDocs, setShowDocs] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [sharingProject, setSharingProject] = useState<Project | null>(null);
  const [pendingInvitations, setPendingInvitations] = useState<PendingInvitation[]>([]);
  const [viewMode, setViewMode] = useState<WorkspaceViewMode>('board');
  const [quickPriority, setQuickPriority] = useState<string>('all');
  const [quickAssignee, setQuickAssignee] = useState<string>('all');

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
    if (!user) {
      setPendingInvitations([]);
      return;
    }
    api.invitations.myPending().then(setPendingInvitations).catch(() => setPendingInvitations([]));
  }, [user, activeOrgId]);

  const tasksRef = useRef<Task[]>(tasks);
  tasksRef.current = tasks;
  const openTaskRef = useRef<Task | null>(openTask);
  openTaskRef.current = openTask;
  const resolvedTaskParamRef = useRef<string | null>(null);

  const resolveTaskFromUrl = useCallback(async (force = false) => {
    if (!canLoadWorkspace) return;
    const taskParam = new URLSearchParams(window.location.search).get('task');
    if (!taskParam) {
      resolvedTaskParamRef.current = null;
      setDeepLinkError(null);
      if (force) {
        setOpenTask(null);
        setIsNewModal(false);
      }
      return;
    }

    const currentOpen = openTaskRef.current;
    if (!force && currentOpen && (currentOpen.id === taskParam || currentOpen.key === taskParam)) {
      resolvedTaskParamRef.current = taskParam;
      return;
    }

    if (!force && resolvedTaskParamRef.current === taskParam) {
      return;
    }

    const linked = tasksRef.current.find(t => t.id === taskParam || t.key === taskParam);
    if (linked) {
      resolvedTaskParamRef.current = taskParam;
      setDeepLinkError(null);
      setOpenTask(linked);
      setIsNewModal(false);
      return;
    }

    if (!force && loading) return;

    resolvedTaskParamRef.current = taskParam;
    try {
      const fetched = await api.getTask(taskParam);
      const currentParam = new URLSearchParams(window.location.search).get('task');
      if (currentParam !== taskParam) return;
      setDeepLinkError(null);
      setOpenTask(fetched);
      setIsNewModal(false);
    } catch (err: unknown) {
      const currentParam = new URLSearchParams(window.location.search).get('task');
      if (currentParam !== taskParam) return;
      const msg = err instanceof Error ? err.message : 'Nie znaleziono zadania';
      setDeepLinkError(`Nie można otworzyć zadania „${taskParam}”: ${msg}`);
    }
  }, [canLoadWorkspace, loading]);

  useEffect(() => {
    void resolveTaskFromUrl(false);
  }, [resolveTaskFromUrl, tasks]);

  useEffect(() => {
    function onPopState() {
      void resolveTaskFromUrl(true);
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [resolveTaskFromUrl]);

  function openTaskDrawer(task: Task) {
    const taskKey = task.key || task.id;
    resolvedTaskParamRef.current = taskKey;
    setDeepLinkError(null);
    setOpenTask(task);
    setIsNewModal(false);
    const url = new URL(window.location.href);
    if (url.searchParams.get('task') !== taskKey) {
      url.searchParams.set('task', taskKey);
      window.history.pushState({}, '', url.toString());
    }
  }

  function closeTaskDrawer() {
    resolvedTaskParamRef.current = null;
    setDeepLinkError(null);
    setOpenTask(null);
    setIsNewModal(false);
    const url = new URL(window.location.href);
    if (url.searchParams.has('task')) {
      url.searchParams.delete('task');
      window.history.replaceState({}, '', url.toString());
    }
  }

  const projectsList = useMemo(() => {
    if (projects.length > 0) return projects.filter(p => p.is_active);
    if (!stats) return [];
    return Object.keys(stats.by_project).sort().map(s => ({
      slug: s,
      name: s,
      prefix: s.substring(0, 3).toUpperCase(),
      color: 'slate',
      is_active: true,
      description: null,
      task_count: stats.by_project[s],
      done_count: 0,
    }));
  }, [projects, stats]);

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
        (t.assignees && t.assignees.some(a => formatMemberName(a.name) === quickAssignee))
        || (t.assignee && formatMemberName(t.assignee) === quickAssignee),
      );
    }
    return list;
  }, [tasks, projectFilter, quickPriority, quickAssignee]);

  const backlogCount = useMemo(() => tasks.filter(t => !t.project).length, [tasks]);

  const myTasksCount = useMemo(() => {
    if (!user) return undefined;
    const myName = formatMemberName(user.name);
    const projectScoped = !projectFilter
      ? tasks
      : projectFilter === 'null'
        ? tasks.filter(t => !t.project)
        : tasks.filter(t => t.project === projectFilter);
    return projectScoped.filter(
      t => (t.assignees && t.assignees.some(a => formatMemberName(a.name) === myName))
        || (t.assignee && formatMemberName(t.assignee) === myName),
    ).length;
  }, [tasks, projectFilter, user]);

  const activeProject = useMemo(
    () => (projectFilter && projectFilter !== 'null'
      ? projects.find(p => p.slug === projectFilter) ?? null
      : null),
    [projects, projectFilter],
  );

  const visibleMembers: TeamMember[] = useMemo(() => {
    const countFor = (cleanName: string, list: Task[]) =>
      list.filter(
        t => t.assignees?.some(a => formatMemberName(a.name) === cleanName)
          || (t.assignee && formatMemberName(t.assignee) === cleanName),
      ).length;

    if (projectFilter && projectFilter !== 'null') {
      const hasProjectScoped = members.some(m => m.project_slug === projectFilter);
      const scoped = hasProjectScoped ? members.filter(m => m.project_slug === projectFilter) : members;
      return scoped.map(m => ({ ...m, task_count: countFor(formatMemberName(m.name), filtered) }));
    }

    const map = new Map<string, TeamMember>();
    for (const m of members) {
      const clean = formatMemberName(m.name);
      if (!map.has(clean)) {
        map.set(clean, { ...m, name: clean });
      } else {
        const existing = map.get(clean)!;
        if (m.role === 'lead') existing.role = 'lead';
        if (!existing.avatar_url && m.avatar_url) existing.avatar_url = m.avatar_url;
      }
    }

    return Array.from(map.values()).map(m => ({
      ...m,
      task_count: countFor(formatMemberName(m.name), tasks),
    }));
  }, [members, projectFilter, filtered, tasks]);

  async function handleSave(data: Partial<Task>) {
    if (isNewModal) return createTask(data);
    if (openTask) return updateTask(openTask.id, data);
    throw new Error('Brak kontekstu zapisu');
  }

  if (authChecked && !user && !isOpenMode) {
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
    const isLoginRoute = pathname === '/login';
    const isWelcomeRoute = pathname === '/welcome';
    const showLanding = !showLoginModal && !authError && !isLoginRoute && (authConfig?.mode === 'saas' || isWelcomeRoute);

    if (showLanding) {
      return (
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-300">
              <div className="inline-block w-10 h-10 border-4 border-slate-700 border-t-amber-400 rounded-full animate-spin" />
            </div>
          }
        >
          <LandingPage
            authConfig={authConfig}
            onLogin={login}
            onOpenApiKeyLogin={() => setShowLoginModal(true)}
          />
        </Suspense>
      );
    }

    return (
      <LoginGate
        user={null}
        authChecked={authChecked}
        authConfig={authConfig}
        authError={authError}
        onLogin={login}
        onBackToLanding={authConfig?.mode === 'saas' ? () => setShowLoginModal(false) : undefined}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {!authChecked && (
        <LoginGate
          user={null}
          authChecked={false}
          authConfig={authConfig}
          authError={authError}
          onLogin={login}
        />
      )}

      <AppHeader
        user={user}
        authChecked={authChecked}
        canWrite={canWrite}
        organizations={organizations}
        activeOrganization={activeOrganization}
        onSelectOrganization={(orgId) => {
          setProjectFilter('');
          setQuickAssignee('all');
          switchOrganization(orgId);
        }}
        onCreateOrganization={createOrganization}
        projects={projects}
        projectsList={projectsList}
        projectFilter={projectFilter}
        backlogCount={backlogCount}
        membersCount={members.length}
        onProjectChange={setProjectFilter}
        onCreateProject={canWrite ? () => setShowProjectWizard(true) : undefined}
        onOpenSearch={() => setShowSearch(true)}
        onNewTask={() => { setOpenTask(null); setIsNewModal(true); }}
        onOpenProfile={() => setShowProfile(true)}
        onOpenNotifications={() => setShowNotifications(true)}
        onOpenProjects={() => setShowProjects(true)}
        onOpenMembers={() => setShowMembers(true)}
        onOpenApiKeys={() => setShowApiKeys(true)}
        onOpenDocs={() => setShowDocs(true)}
        onLogin={() => login()}
        onLogout={logout}
      />

      <TeamMembersBar
        members={visibleMembers}
        activeAssignee={quickAssignee}
        onSelectAssignee={setQuickAssignee}
      />

      <BoardToolbar
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        quickPriority={quickPriority}
        onPriorityChange={setQuickPriority}
        quickAssignee={quickAssignee}
        onAssigneeChange={setQuickAssignee}
        members={visibleMembers}
        currentUser={user}
        myTasksCount={myTasksCount}
        filteredCount={filtered.length}
        canWrite={canWrite}
        activeProject={activeProject}
        stats={stats}
        onShareProject={setSharingProject}
        onReload={reload}
      />

      <main className="flex-1 max-w-[1800px] mx-auto w-full p-4">
        {error && (
          <div className="card p-4 mb-4 border-rose-300 bg-rose-50" role="alert">
            <p className="text-sm text-rose-700 font-bold">⚠ {error}</p>
          </div>
        )}
        {deepLinkError && (
          <div className="card p-4 mb-4 border-amber-300 bg-amber-50 flex items-center justify-between gap-3" role="alert">
            <p className="text-sm text-amber-800 font-bold">⚠ {deepLinkError}</p>
            <button
              type="button"
              onClick={() => setDeepLinkError(null)}
              aria-label="Zamknij komunikat"
              className="text-amber-600 hover:text-amber-900 text-lg leading-none px-1"
            >
              ×
            </button>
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
            onMove={(id, status) => {
              if (!canWrite) return;
              updateStatus(id, status as TaskStatus);
            }}
            onOpen={openTaskDrawer}
          />
        ) : viewMode === 'backlog' ? (
          <BacklogSprintView
            tasks={filtered}
            sprints={sprints}
            projects={projects.length > 0 ? projects : projectsList}
            defaultProject={projectFilter && projectFilter !== 'null' ? projectFilter : undefined}
            canWrite={canWrite}
            onOpenTask={openTaskDrawer}
            onReorderTasks={reorderTasks}
            onCreateTask={createTask}
            onCreateSprint={createSprint}
            onUpdateSprint={updateSprint}
            onStartSprint={startSprint}
            onCompleteSprint={completeSprint}
            onDeleteSprint={deleteSprint}
          />
        ) : viewMode === 'summary' ? (
          <ProjectSummaryView
            stats={stats}
            activeProject={activeProject}
            onOpenTask={openTaskDrawer}
            onOpenBacklog={() => setViewMode('backlog')}
            onFilterByAssignee={(memberName) => {
              setQuickAssignee(memberName);
              setViewMode('list');
            }}
          />
        ) : (
          <TaskListView
            tasks={filtered}
            projects={projects.length > 0 ? projects : projectsList}
            members={members}
            currentUser={user}
            defaultProject={projectFilter && projectFilter !== 'null' ? projectFilter : undefined}
            canWrite={canWrite}
            onOpen={openTaskDrawer}
            onUpdate={async (id, data) => {
              const updated = await updateTask(id, data);
              setOpenTask(prev => (prev && prev.id === id ? { ...prev, ...updated } : prev));
            }}
            onCreate={createTask}
            onAssign={async (id, member) => {
              const updated = await assign(id, member);
              setOpenTask(prev => (prev && prev.id === id ? { ...prev, ...updated } : prev));
              return updated;
            }}
            onUnassign={async (id, memberId) => {
              const updated = await unassign(id, memberId);
              setOpenTask(prev => (prev && prev.id === id ? { ...prev, ...updated } : prev));
              return updated;
            }}
          />
        )}
      </main>

      {(openTask || isNewModal) && (
        <TaskModal
          task={openTask}
          isNew={isNewModal}
          canEdit={canWrite}
          escapeDisabled={
            showSearch
            || showProjects
            || showProjectWizard
            || showMembers
            || showProfile
            || showNotifications
            || showApiKeys
            || showDocs
            || Boolean(sharingProject)
          }
          defaultProject={projectFilter && projectFilter !== 'null' ? projectFilter : undefined}
          onClose={closeTaskDrawer}
          onSave={handleSave}
          onDelete={deleteTask}
          onAssign={async (id, member) => {
            const updated = await assign(id, member);
            setOpenTask(prev => (prev && prev.id === id ? { ...prev, ...updated } : updated));
            return updated;
          }}
          onUnassign={async (id, memberId) => {
            const updated = await unassign(id, memberId);
            setOpenTask(prev => (prev && prev.id === id ? { ...prev, ...updated } : updated));
            return updated;
          }}
          onCreateSubtask={createSubtask}
          onLinkTask={linkTask}
          onUnlinkTask={unlinkTask}
          onLogTime={logTime}
          onGetTime={getTime}
          members={members}
          projects={projectsList}
          sprints={sprints}
          currentUser={user}
        />
      )}

      {showProjects && (
        <ProjectManager
          projects={projects}
          onCreate={async (data) => createProject(data)}
          onUpdate={async (slug, data) => { await updateProject(slug, data); }}
          onDelete={async (slug) => { await deleteProject(slug); }}
          onShare={(p) => { setShowProjects(false); setSharingProject(p); }}
          onClose={() => { setShowProjects(false); reload(); }}
        />
      )}

      {showProjectWizard && (
        <ProjectWizardModal
          projects={projects}
          onCreate={async (data) => createProject(data)}
          onCreated={(created) => {
            if (created && typeof created === 'object' && 'slug' in created && typeof (created as Project).slug === 'string') {
              setProjectFilter((created as Project).slug);
            }
          }}
          onClose={() => setShowProjectWizard(false)}
        />
      )}

      {showMembers && (
        <MemberManager
          members={members}
          orgMembers={orgMembers}
          activeOrgId={activeOrgId}
          canManage={canManage}
          projects={projects.map(p => ({ slug: p.slug, name: p.name, prefix: p.prefix }))}
          onCreate={async (project_slug, name, role) => { await createMember(project_slug, name, role); }}
          onUpdate={async (id, data) => { await updateMember(id, data); }}
          onDelete={async (id) => { await deleteMember(id); }}
          onReloadMembers={reloadMembers}
          onClose={() => { setShowMembers(false); reloadMembers(); }}
        />
      )}

      {showProfile && user && (
        <UserProfileModal
          user={user}
          authConfig={authConfig}
          activeOrganization={activeOrganization}
          onRefreshAuth={refreshAuth}
          onOpenNotifications={() => setShowNotifications(true)}
          onOpenApiKeys={() => setShowApiKeys(true)}
          onClose={() => setShowProfile(false)}
        />
      )}

      <FlowNotificationsModal
        isOpen={showNotifications}
        onClose={() => setShowNotifications(false)}
      />

      <PendingInvitationsModal
        invitations={pendingInvitations}
        onAccept={async (id) => {
          await api.invitations.accept(id);
          setPendingInvitations(prev => prev.filter(i => i.id !== id));
          reloadMembers();
        }}
        onDecline={async (id) => {
          await api.invitations.decline(id);
          setPendingInvitations(prev => prev.filter(i => i.id !== id));
        }}
        onDismiss={() => setPendingInvitations([])}
      />

      <GlobalSearch
        isOpen={showSearch}
        onClose={() => setShowSearch(false)}
        tasks={tasks}
        projects={projectsList}
        members={members}
        onSelectTask={openTaskDrawer}
        onSelectProject={setProjectFilter}
      />

      <ApiKeyManager
        isOpen={showApiKeys}
        onClose={() => setShowApiKeys(false)}
      />

      <ApiDocsModal
        isOpen={showDocs}
        onClose={() => setShowDocs(false)}
      />

      {sharingProject && (
        <ProjectShareModal
          project={sharingProject}
          onClose={() => setSharingProject(null)}
        />
      )}

      <footer className="text-center py-3 text-xs text-slate-400 border-t border-slate-200 bg-white flex flex-wrap items-center justify-center gap-3">
        <span>Hubsys Tasks • Open-Core Kanban &amp; Ecosystem Manager</span>
        <span>·</span>
        <a
          href="https://docs.hubsys.pl/tasks/introduction"
          target="_blank"
          rel="noopener noreferrer"
          className="text-slate-500 hover:text-hubsys-action font-semibold transition"
        >
          Dokumentacja (docs.hubsys.pl)
        </a>
      </footer>
    </div>
  );
}
