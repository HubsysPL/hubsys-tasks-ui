import { useState, useEffect, useCallback } from 'react';
import { Task, Sprint, Stats, Project, TeamMember, MemberRole, OrganizationMember } from '../types';
import { api } from '../api';

function getInitialProject(): string {
  if (typeof window === 'undefined') return '';
  try {
    const url = new URL(window.location.href);
    const fromUrl = url.searchParams.get('project');
    if (fromUrl !== null) return fromUrl;
    const fromLs = window.localStorage?.getItem('tasks_active_project');
    if (fromLs !== null && fromLs !== undefined) return fromLs;
  } catch {}
  return '';
}

function mapOrgMembersToTeamMembers(orgMembers: OrganizationMember[]): TeamMember[] {
  return orgMembers.map((m) => ({
    id: m.id,
    project_slug: '',
    name: m.name,
    email: m.email,
    avatar_url: m.avatar_url ?? null,
    role: m.role === 'owner' || m.role === 'admin' ? 'lead' : 'member',
    task_count: 0,
  }));
}

export function useTasks(activeOrgId: string | null, enabled: boolean) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [sprints, setSprints] = useState<Sprint[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [orgMembers, setOrgMembers] = useState<OrganizationMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [projectFilter, setProjectFilterState] = useState<string>(getInitialProject);

  const setProjectFilter = useCallback((slug: string) => {
    setProjectFilterState(slug);
    try {
      if (slug) {
        window.localStorage?.setItem('tasks_active_project', slug);
      } else {
        window.localStorage?.removeItem('tasks_active_project');
      }
      const url = new URL(window.location.href);
      if (slug) {
        url.searchParams.set('project', slug);
      } else {
        url.searchParams.delete('project');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {}
  }, []);

  useEffect(() => {
    const onPopState = () => {
      try {
        const url = new URL(window.location.href);
        const p = url.searchParams.get('project') || '';
        setProjectFilterState(p);
      } catch {}
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const reloadMembers = useCallback(async (project?: string) => {
    if (activeOrgId) {
      const fetchedOrgMembers = await api.organizations.members(activeOrgId).catch(() => null);
      if (fetchedOrgMembers) {
        setOrgMembers(fetchedOrgMembers);
        const mapped = mapOrgMembersToTeamMembers(fetchedOrgMembers);
        setMembers(mapped);
        return mapped;
      }
    }

    const legacyMembers = await api.members(project).catch(() => null);
    if (legacyMembers && legacyMembers.length > 0) {
      setMembers(legacyMembers);
      return legacyMembers;
    }

    setMembers([]);
    return [];
  }, [activeOrgId]);

  const refreshMeta = useCallback(() => {
    api.stats(projectFilter).then(setStats).catch(() => {});
    api.sprints.list(projectFilter).then(setSprints).catch(() => {});
  }, [projectFilter]);

  const load = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [list, s, proj, spr] = await Promise.all([
        api.listTasks(projectFilter),
        api.stats(projectFilter),
        api.projects().catch(() => []),
        api.sprints.list(projectFilter).catch(() => []),
      ]);
      setTasks(list);
      setStats(s);
      setProjects(proj);
      setSprints(spr);
      await reloadMembers();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Błąd pobierania danych');
    } finally {
      setLoading(false);
    }
  }, [enabled, projectFilter, activeOrgId, reloadMembers]);

  useEffect(() => {
    load();
  }, [load]);

  const updateStatus = useCallback(async (id: string, status: Task['status']) => {
    setTasks(prev => prev.map(t => (t.id === id ? { ...t, status } : t)));
    try {
      await api.updateTask(id, { status });
      refreshMeta();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Błąd zmiany statusu');
      await load();
    }
  }, [load, refreshMeta]);

  const updateTask = useCallback(async (id: string, data: Partial<Task>) => {
    const updated = await api.updateTask(id, data);
    setTasks(prev => prev.map(t => (t.id === id ? updated : t)));
    refreshMeta();
    return updated;
  }, [refreshMeta]);

  const reorderTasks = useCallback(async (taskIds: string[], sprintId: string | null) => {
    if (taskIds.length === 0) return;
    const orderMap = new Map(taskIds.map((id, idx) => [id, idx]));
    const sprintName = sprintId ? (sprints.find(s => s.id === sprintId)?.name ?? null) : null;

    setTasks(prev => prev.map(t => {
      if (!orderMap.has(t.id)) return t;
      return {
        ...t,
        sprint_id: sprintId,
        sprint_name: sprintName,
        sort_order: orderMap.get(t.id)!,
      };
    }));

    try {
      const updated = await api.reorderTasks(taskIds, sprintId);
      const updatedMap = new Map(updated.map(t => [t.id, t]));
      setTasks(prev => prev.map(t => updatedMap.get(t.id) ?? t));
      refreshMeta();
    } catch (err: unknown) {
      await load();
      throw err;
    }
  }, [sprints, refreshMeta, load]);

  const createTask = useCallback(async (data: Partial<Task>) => {
    const created = await api.createTask(data);
    setTasks(prev => [...prev, created]);
    refreshMeta();
    return created;
  }, [refreshMeta]);

  const deleteTask = useCallback(async (id: string) => {
    await api.deleteTask(id);
    setTasks(prev => prev.filter(t => t.id !== id));
    refreshMeta();
  }, [refreshMeta]);

  const createSprint = useCallback(async (data: Parameters<typeof api.sprints.create>[0]) => {
    const created = await api.sprints.create(data);
    setSprints(prev => [created, ...prev]);
    refreshMeta();
    return created;
  }, [refreshMeta]);

  const updateSprint = useCallback(async (id: string, data: Parameters<typeof api.sprints.update>[1]) => {
    const updated = await api.sprints.update(id, data);
    setSprints(prev => prev.map(s => (s.id === id ? updated : s)));
    refreshMeta();
    return updated;
  }, [refreshMeta]);

  const startSprint = useCallback(async (id: string) => {
    const started = await api.sprints.start(id);
    setSprints(prev => prev.map(s => (s.id === id ? started : s)));
    refreshMeta();
    return started;
  }, [refreshMeta]);

  const completeSprint = useCallback(async (id: string, moveIncompleteTo?: string | null) => {
    const completed = await api.sprints.complete(id, moveIncompleteTo);
    await load();
    return completed;
  }, [load]);

  const deleteSprint = useCallback(async (id: string) => {
    await api.sprints.delete(id);
    setSprints(prev => prev.filter(s => s.id !== id));
    setTasks(prev => prev.map(t => (t.sprint_id === id ? { ...t, sprint_id: null, sprint_name: null } : t)));
    refreshMeta();
  }, [refreshMeta]);

  const assign = useCallback(async (id: string, member: string) => {
    const updated = await api.assign(id, member);
    setTasks(prev => prev.map(t => (t.id === id ? updated : t)));
    reloadMembers().catch(() => {});
    return updated;
  }, [reloadMembers]);

  const unassign = useCallback(async (id: string, memberId: number | string) => {
    const updated = await api.unassign(id, memberId);
    setTasks(prev => prev.map(t => (t.id === id ? updated : t)));
    reloadMembers().catch(() => {});
    return updated;
  }, [reloadMembers]);

  const reloadProjects = useCallback(async () => {
    const proj = await api.projects().catch(() => []);
    setProjects(proj);
    return proj;
  }, []);

  const createProject = useCallback(async (data: Parameters<typeof api.createProject>[0]) => {
    const created = await api.createProject(data);
    setProjects(prev => [...prev, created].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)));
    api.stats().then(setStats).catch(() => {});
    return created;
  }, []);

  const updateProject = useCallback(async (slug: string, data: Parameters<typeof api.updateProject>[1]) => {
    const updated = await api.updateProject(slug, data);
    setProjects(prev => prev.map(p => (p.slug === slug ? updated : p)));
    api.stats().then(setStats).catch(() => {});
    return updated;
  }, []);

  const deleteProject = useCallback(async (slug: string) => {
    const result = await api.deleteProject(slug);
    await reloadProjects();
    api.stats().then(setStats).catch(() => {});
    return result;
  }, [reloadProjects]);

  const createMember = useCallback(async (project_slug: string, name: string, role: MemberRole = 'member') => {
    const created = await api.createMember(project_slug, name, role);
    setMembers(prev => [...prev, created]);
    return created;
  }, []);

  const updateMember = useCallback(async (id: number | string, data: Parameters<typeof api.updateMember>[1]) => {
    const updated = await api.updateMember(id, data);
    setMembers(prev => prev.map(m => (m.id === id ? updated : m)));
    return updated;
  }, []);

  const deleteMember = useCallback(async (id: number | string) => {
    await api.deleteMember(id);
    setMembers(prev => prev.filter(m => m.id !== id));
  }, []);

  const createSubtask = useCallback(async (parentId: string, data: { title: string; priority?: string }) => {
    const created = await api.createSubtask(parentId, data);
    setTasks(prev => [...prev, created]);
    return created;
  }, []);

  const linkTask = useCallback(async (src: string, target_id: string, type: 'blocks' | 'blocked_by' | 'relates_to' | 'duplicates') => {
    await api.linkTask(src, target_id, type);
    api.getTask(src).then(t => setTasks(prev => prev.map(x => (x.id === src ? t : x)))).catch(() => {});
  }, []);

  const unlinkTask = useCallback(async (src: string, target: string, type?: string) => {
    await api.unlinkTask(src, target, type);
    api.getTask(src).then(t => setTasks(prev => prev.map(x => (x.id === src ? t : x)))).catch(() => {});
  }, []);

  const logTime = useCallback(async (id: string, minutes: number, note?: string) => {
    const res = await api.logTime(id, minutes, note);
    api.getTask(id).then(t => setTasks(prev => prev.map(x => (x.id === id ? t : x)))).catch(() => {});
    return res;
  }, []);

  const getTime = useCallback((id: string) => api.getTime(id), []);

  return {
    tasks, sprints, stats, projects, members, orgMembers, loading, error,
    projectFilter, setProjectFilter,
    reload: load,
    reloadProjects, reloadMembers,
    updateStatus, updateTask, reorderTasks, createTask, deleteTask,
    createSprint, updateSprint, startSprint, completeSprint, deleteSprint,
    assign, unassign,
    createProject, updateProject, deleteProject,
    createMember, updateMember, deleteMember,
    createSubtask, linkTask, unlinkTask, logTime, getTime,
  };
}
