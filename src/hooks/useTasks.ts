import { useState, useEffect, useCallback } from 'react';
import { Task, Stats } from '../types';
import { api } from '../api';

export function useTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [projectFilter, setProjectFilter] = useState<string>('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, s] = await Promise.all([api.listTasks(projectFilter), api.stats()]);
      setTasks(list);
      setStats(s);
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

  return {
    tasks, stats, loading, error,
    projectFilter, setProjectFilter,
    reload: load,
    updateStatus, updateTask, createTask, deleteTask,
  };
}
