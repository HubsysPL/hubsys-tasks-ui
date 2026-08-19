import { Task, TaskNote, Stats, Project, TeamMember, AuthUser, MemberRole, ProjectStatus } from './types';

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

  assign: (id: string, member: string) =>
    req<{ data: Task }>(`/tasks/${id}/assign`, { method: 'POST', body: JSON.stringify({ member }) }).then(r => r.data),

  unassign: (id: string, memberId: number) =>
    req<{ data: Task }>(`/tasks/${id}/assign/${memberId}`, { method: 'DELETE' }).then(r => r.data),

  projects: (filter?: { activeOnly?: boolean }) =>
    req<{ data: Project[] }>(`/projects${filter?.activeOnly ? '?active=1' : ''}`).then(r => r.data),

  createProject: (data: {
    slug: string;
    name: string;
    prefix?: string;
    description?: string;
    color?: string;
    is_active?: boolean;
    status?: ProjectStatus;
    logo_url?: string;
    repository_url?: string;
    website?: string;
    contact_email?: string;
    matrix_room_id?: string;
    sort_order?: number;
  }) =>
    req<{ data: Project }>(`/projects`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

  updateProject: (slug: string, data: Partial<{
    name: string;
    prefix: string;
    description: string;
    color: string;
    is_active: boolean;
    status: ProjectStatus;
    logo_url: string;
    repository_url: string;
    website: string;
    contact_email: string;
    matrix_room_id: string;
    sort_order: number;
  }>) =>
    req<{ data: Project }>(`/projects/${encodeURIComponent(slug)}`, { method: 'PATCH', body: JSON.stringify(data) }).then(r => r.data),

  deleteProject: (slug: string) =>
    req<{ data: { slug: string; deleted?: boolean; deactivated?: boolean; reason?: string } }>(`/projects/${encodeURIComponent(slug)}`, { method: 'DELETE' }).then(r => r.data),

  members: (project?: string) =>
    req<{ data: TeamMember[] }>(`/members${project ? `?project=${encodeURIComponent(project)}` : ''}`).then(r => r.data),

  createMember: (project_slug: string, name: string, role: MemberRole = 'member') =>
    req<{ data: TeamMember }>(`/members`, { method: 'POST', body: JSON.stringify({ project_slug, name, role }) }).then(r => r.data),

  updateMember: (id: number, data: { name?: string; role?: MemberRole }) =>
    req<{ data: TeamMember }>(`/members/${id}`, { method: 'PATCH', body: JSON.stringify(data) }).then(r => r.data),

  deleteMember: (id: number) =>
    req<{ data: { id: number; deleted: boolean } }>(`/members/${id}`, { method: 'DELETE' }).then(r => r.data),

  stats: () =>
    req<{ data: Stats }>(`/stats`).then(r => r.data),

  health: () => req<{ ok: boolean }>(`/health`),

  me: () =>
    req<{ data: AuthUser | null }>(`/auth/me`).then(r => r.data),

  login: () => {
    window.location.href = `${BASE}/auth/login`;
  },

  logout: () =>
    req<{ ok: boolean }>(`/auth/logout`, { method: 'POST' }).then(r => r.ok),
};
