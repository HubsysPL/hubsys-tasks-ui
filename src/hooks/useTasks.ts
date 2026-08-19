import { useState, useEffect, useCallback } from 'react';
import { Task, Stats, Project, TeamMember, AuthUser, MemberRole, ProjectStatus } from '../types';
import { api } from '../api';

export function useTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [projectFilter, setProjectFilter] = useState<string>('');

  // Sprawdź status logowania (OAuth przez Hubsys)
  useEffect(() => {
    api.me().then(u => setUser(u)).catch(() => setUser(null)).finally(() => setAuthChecked(true));
  }, []);

  const login = useCallback(() => { api.login(); }, []);
  const logout = useCallback(async () => {
    await api.logout().catch(() => {});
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
  };
}