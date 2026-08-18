import { Task, TaskNote, Stats } from './types';

const BASE = '/api';

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  listTasks: (project?: string) =>
    req<{ data: Task[] }>(`/tasks${project ? `?project=${project}` : ''}`).then(r => r.data),

  getTask: (id: string) =>
    req<{ data: Task & { notes: TaskNote[] } }>(`/tasks/${id}`).then(r => r.data),

  createTask: (data: Partial<Task>) =>
    req<{ data: Task }>(`/tasks`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

  updateTask: (id: string, data: Partial<Task>) =>
    req<{ data: Task }>(`/tasks/${id}`, { method: 'PATCH', body: JSON.stringify(data) }).then(r => r.data),

  deleteTask: (id: string) =>
    req<{ ok: boolean }>(`/tasks/${id}`, { method: 'DELETE' }),

  addNote: (id: string, note: string) =>
    req<{ data: TaskNote }>(`/tasks/${id}/notes`, { method: 'POST', body: JSON.stringify({ note }) }).then(r => r.data),

  deleteNote: (id: string, noteId: number) =>
    req<{ ok: boolean }>(`/tasks/${id}/notes/${noteId}`, { method: 'DELETE' }),

  stats: () =>
    req<{ data: Stats }>(`/stats`).then(r => r.data),

  health: () => req<{ ok: boolean }>(`/health`),
};
