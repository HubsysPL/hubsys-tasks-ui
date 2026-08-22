import { useState, useEffect, useCallback } from 'react';
import { Task, Stats, Project, TeamMember, AuthUser, MemberRole, ProjectStatus } from '../types';
import { api, clearApiKey } from '../api';

function hasApiKey(): boolean {
  try { return !!window.localStorage?.getItem('tasks_api_key'); } catch { return false; }
}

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

export function useTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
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

  // Listen to browser Back/Forward (popstate)
  useEffect(() => {
    const onPopState = () => {
      try {
        const url = new URL(window.location.href);
        const p = url.searchParams.get('project') || '';
        setProjectFilterState(p);
        if (p) {
          window.localStorage?.setItem('tasks_active_project', p);
        } else {
          window.localStorage?.removeItem('tasks_active_project');
        }
      } catch {}
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sprawdź status logowania: zawsze przez /api/auth/me (sesja OAuth cookie
  // LUB Bearer klucz z localStorage). Zero hardcodowania — nieaktualny klucz
  // (np. po re-login na innym urządzeniu) jest wykrywany i czyszczony.
  useEffect(() => {
    api.me()
      .then((u) => {
        if (!u) clearApiKey();
        setUser(u ?? null);
      })
      .catch(() => {
        clearApiKey();
        setUser(null);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  const login = useCallback(() => { api.login(); }, []);
  const logout = useCallback(async () => {
    await api.logout().catch(() => {});
    clearApiKey();
    setUser(null);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, s, proj, mem] = await Promise.all([
        api.listTasks(projectFilter),
        api.stats(),
        api.projects().catch(() => []),
        api.members().catch(() => []),
      ]);
      setTasks(list);
      setStats(s);
      setProjects(proj);
      setMembers(mem);
    } catch (err: any) {
      setError(err.message || 'Błąd pobierania danych');
    } finally {
      setLoading(false);
    }
  }, [projectFilter]);

  useEffect(() => { load(); }, [load]);

  const updateStatus = useCallback(async (id: string, status: Task['status']) => {
    // Optimistic: local first
    setTasks(prev => prev.map(t => t.id === id ? { ...t, status } : t));
    try {
      await api.updateTask(id, { status });
      // Refresh stats in background
      api.stats().then(s => setStats(s)).catch(() => {});
    } catch (err: any) {
      setError(err.message);
      // Revert on error
      await load();
    }
  }, [load]);

  const updateTask = useCallback(async (id: string, data: Partial<Task>) => {
    const updated = await api.updateTask(id, data);
    setTasks(prev => prev.map(t => t.id === id ? updated : t));
    api.stats().then(s => setStats(s)).catch(() => {});
    return updated;
  }, []);

  const createTask = useCallback(async (data: Partial<Task>) => {
    const created = await api.createTask(data);
    setTasks(prev => [...prev, created]);
    api.stats().then(s => setStats(s)).catch(() => {});
    return created;
  }, []);

  const deleteTask = useCallback(async (id: string) => {
    await api.deleteTask(id);
    setTasks(prev => prev.filter(t => t.id !== id));
    api.stats().then(s => setStats(s)).catch(() => {});
  }, []);

  const assign = useCallback(async (id: string, member: string) => {
    const updated = await api.assign(id, member);
    setTasks(prev => prev.map(t => t.id === id ? updated : t));
    api.members().then(setMembers).catch(() => {});
    return updated;
  }, []);

  const unassign = useCallback(async (id: string, memberId: number) => {
    const updated = await api.unassign(id, memberId);
    setTasks(prev => prev.map(t => t.id === id ? updated : t));
    api.members().then(setMembers).catch(() => {});
    return updated;
  }, []);

  const reloadProjects = useCallback(async () => {
    const proj = await api.projects().catch(() => []);
    setProjects(proj);
    return proj;
  }, []);

  const reloadMembers = useCallback(async (project?: string) => {
    const mem = await api.members(project).catch(() => []);
    setMembers(mem);
    return mem;
  }, []);

  const createProject = useCallback(async (data: Parameters<typeof api.createProject>[0]) => {
    const created = await api.createProject(data);
    setProjects(prev => [...prev, created].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)));
    api.stats().then(setStats).catch(() => {});
    return created;
  }, []);

  const updateProject = useCallback(async (slug: string, data: Parameters<typeof api.updateProject>[1]) => {
    const updated = await api.updateProject(slug, data);
    setProjects(prev => prev.map(p => p.slug === slug ? updated : p));
    api.stats().then(setStats).catch(() => {});
    return updated;
  }, []);

  const deleteProject = useCallback(async (slug: string) => {
    const result = await api.deleteProject(slug);
    // Odśwież listę (deaktywowany może nadal istnieć z is_active=false)
    await reloadProjects();
    api.stats().then(setStats).catch(() => {});
    return result;
  }, [reloadProjects]);

  const createMember = useCallback(async (project_slug: string, name: string, role: MemberRole = 'member') => {
    const created = await api.createMember(project_slug, name, role);
    setMembers(prev => [...prev, created]);
    return created;
  }, []);

  const updateMember = useCallback(async (id: number, data: Parameters<typeof api.updateMember>[1]) => {
    const updated = await api.updateMember(id, data);
    setMembers(prev => prev.map(m => m.id === id ? updated : m));
    return updated;
  }, []);

  const deleteMember = useCallback(async (id: number) => {
    await api.deleteMember(id);
    setMembers(prev => prev.filter(m => m.id !== id));
  }, []);

  // === Subtasks / Links / Time (INF-9, INF-10, INF-11) ===
  const createSubtask = useCallback(async (parentId: string, data: { title: string; priority?: string }) => {
    const created = await api.createSubtask(parentId, data);
    setTasks(prev => [...prev, created]);
    return created;
  }, []);

  const linkTask = useCallback(async (src: string, target_id: string, type: 'blocks' | 'blocked_by' | 'relates_to' | 'duplicates') => {
    await api.linkTask(src, target_id, type);
    api.getTask(src).then(t => setTasks(prev => prev.map(x => x.id === src ? t : x))).catch(() => {});
  }, []);

  const unlinkTask = useCallback(async (src: string, target: string, type?: string) => {
    await api.unlinkTask(src, target, type);
    api.getTask(src).then(t => setTasks(prev => prev.map(x => x.id === src ? t : x))).catch(() => {});
  }, []);

  const logTime = useCallback(async (id: string, minutes: number, note?: string) => {
    const res = await api.logTime(id, minutes, note);
    api.getTask(id).then(t => setTasks(prev => prev.map(x => x.id === id ? t : x))).catch(() => {});
    return res;
  }, []);

  const getTime = useCallback((id: string) => api.getTime(id), []);

  const acceptInvitation = useCallback(async (id: number) => {
    await api.invitations.accept(id);
    await load();
    await reloadMembers();
  }, [load, reloadMembers]);

  const declineInvitation = useCallback(async (id: number) => {
    await api.invitations.decline(id);
  }, []);

  return {
    tasks, stats, projects, members, loading, error,
    user, authChecked, login, logout,
    projectFilter, setProjectFilter,
    reload: load,
    reloadProjects, reloadMembers,
    updateStatus, updateTask, createTask, deleteTask,
    assign, unassign,
    createProject, updateProject, deleteProject,
    createMember, updateMember, deleteMember,
    createSubtask, linkTask, unlinkTask, logTime, getTime,
    acceptInvitation, declineInvitation,
  };
}