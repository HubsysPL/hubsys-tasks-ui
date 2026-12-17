import { Task, TaskNote, Stats, Project, TeamMember, AuthUser, MemberRole, ProjectStatus, ApiKey, CreatedApiKey, SearchResult } from './types';

const BASE = '/api';

/** Pobiera Bearer token z localStorage / window.__TASKS_API_KEY__ / query string (?key=). */
function getApiKey(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const fromLs = window.localStorage?.getItem('tasks_api_key');
    if (fromLs) return fromLs;
  } catch {}
  // @ts-ignore - global injected at runtime
  const w = window as any;
  if (w.__TASKS_API_KEY__) return w.__TASKS_API_KEY__;
  // Allow ?key=... in URL (one-shot, potem wyczyść)
  const url = new URL(window.location.href);
  const fromQuery = url.searchParams.get('key');
  if (fromQuery) {
    try { window.localStorage?.setItem('tasks_api_key', fromQuery); } catch {}
    url.searchParams.delete('key');
    window.history.replaceState({}, '', url.toString());
    return fromQuery;
  }
  return null;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const apiKey = getApiKey();
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(init?.headers as any || {}) };
  if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include', // ważne dla OAuth session cookie (tasks_session)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export function setApiKey(key: string) {
  try { window.localStorage?.setItem('tasks_api_key', key); } catch {}
}

export function clearApiKey() {
  try { window.localStorage?.removeItem('tasks_api_key'); } catch {}
}

export const api = {
  listTasks: (project?: string) =>
    req<{ data: Task[] }>(`/tasks${project && project !== 'null' ? `?project=${encodeURIComponent(project)}` : ''}`).then(r => r.data),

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

  editNote: (id: string, noteId: number, note: string) =>
    req<{ data: TaskNote }>(`/tasks/${id}/notes/${noteId}`, { method: 'PATCH', body: JSON.stringify({ note }) }).then(r => r.data),

  deleteNote: (id: string, noteId: number) =>
    req<{ ok: boolean }>(`/tasks/${id}/notes/${noteId}`, { method: 'DELETE' }),

  createSubtask: (parentId: string, data: { title: string; description?: string; priority?: string; tags?: string }) =>
    req<{ data: Task }>(`/tasks/${parentId}/subtasks`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

  linkTask: (src: string, target_id: string, type: 'blocks' | 'blocked_by' | 'relates_to' | 'duplicates') =>
    req<{ data: unknown }>(`/tasks/${src}/links`, { method: 'POST', body: JSON.stringify({ target_id, type }) }).then(r => r.data),

  unlinkTask: (src: string, target: string, type?: string) =>
    req<{ data: unknown }>(`/tasks/${src}/links/${target}${type ? `?type=${type}` : ''}`, { method: 'DELETE' }).then(r => r.data),

  logTime: (id: string, minutes: number, note?: string) =>
    req<{ data: unknown }>(`/tasks/${id}/time`, { method: 'POST', body: JSON.stringify({ minutes, note }) }).then(r => r.data),

  getTime: (id: string) =>
    req<{ data: { entries: Array<{ id: number; minutes: number; note: string | null; agent_name: string; started_at: string }>; summary: { total: number; n: number } } }>(`/tasks/${id}/time`).then(r => r.data),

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
    parent_slug?: string | null;
    sprint_deadline?: string | null;
  }) =>
    req<{ data: Project }>(`/projects`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

  updateProject: (slug: string, data: Partial<{
    name: string;
    prefix: string;
    description: string;
    color: string;
    is_active: boolean;
    status?: ProjectStatus;
    logo_url?: string;
    repository_url?: string;
    website?: string;
    contact_email?: string;
    matrix_room_id?: string;
    sort_order?: number;
    parent_slug?: string | null;
    sprint_deadline?: string | null;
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
    // OAuth flow: redirect do /api/auth/login (zwraca 302 do WDO authorize)
    window.location.href = `${BASE}/auth/login`;
  },

  logout: () =>
    req<{ ok: boolean }>(`/auth/logout`, { method: 'POST' }).then(r => r.ok),

  attachments: (taskId: string) =>
    req<{ data: Array<{ id: number; task_id: string; filename: string; mime_type: string; size_bytes: number; uploaded_by: string; created_at: string }> }>(`/tasks/${encodeURIComponent(taskId)}/attachments`).then(r => r.data),

  uploadAttachment: async (taskId: string, file: File): Promise<{ id: number; filename: string; s3_key: string; size: number }> => {
    const apiKey = getApiKey();
    const form = new FormData();
    form.append('file', file);
    const headers: Record<string, string> = {};
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
    const res = await fetch(`${BASE}/tasks/${encodeURIComponent(taskId)}/attachments`, { method: 'POST', headers, body: form });
    if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
    return res.json();
  },

  deleteAttachment: (id: number) =>
    req<{ ok: boolean }>(`/attachments/${id}`, { method: 'DELETE' }).then(r => r.ok),

  attachmentDownloadUrl: (id: number) => {
    const apiKey = getApiKey();
    const url = new URL(`${window.location.origin}${BASE}/attachments/${id}/download`);
    if (apiKey) url.searchParams.set('key', apiKey);
    return url.toString();
  },

  invitations: {
    list: (projectSlug: string) =>
      req<{ data: Array<{ id: number; project_slug: string; invitee_hid: string | null; invitee_email: string | null; role: string; status: string; message: string | null; created_at: string; inviter_name: string | null }> }>(`/projects/${encodeURIComponent(projectSlug)}/invitations`).then(r => r.data),

    create: (projectSlug: string, data: { hid?: string; email?: string; role?: string; message?: string }) =>
      req<{ data: { id: number; token: string; project_slug: string; role: string; expires_at: string } }>(`/projects/${encodeURIComponent(projectSlug)}/invitations`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

    myPending: () =>
      req<{ data: Array<{ id: number; project_slug: string; project_name: string; project_prefix: string; inviter_name: string | null; role: string; message: string | null; created_at: string; expires_at: string }> }>(`/invitations/mine`).then(r => r.data),

    accept: (id: number) =>
      req<{ data: { id: number; status: string; project: string } }>(`/invitations/${id}/accept`, { method: 'POST' }).then(r => r.data),

    decline: (id: number) =>
      req<{ data: { id: number; status: string } }>(`/invitations/${id}/decline`, { method: 'POST' }).then(r => r.data),

    revoke: (id: number) =>
      req<{ data: { id: number; deleted: boolean } }>(`/invitations/${id}`, { method: 'DELETE' }).then(r => r.data),
  },

  search: (q: string) =>
    req<{ data: SearchResult }>(`/search?q=${encodeURIComponent(q)}`).then(r => r.data),

  keys: {
    list: () =>
      req<{ data: ApiKey[] }>(`/keys`).then(r => r.data),

    create: (data: { name: string; type?: 'agent' | 'pat'; expires_days?: number | null }) =>
      req<{ data: CreatedApiKey }>(`/keys`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

    revoke: (id: number) =>
      req<{ data: ApiKey }>(`/keys/${id}/revoke`, { method: 'POST' }).then(r => r.data),

    delete: (id: number) =>
      req<{ ok: boolean }>(`/keys/${id}`, { method: 'DELETE' }),
  },

  shares: {
    list: (projectSlug: string) =>
      req<{ data: import('./types').ProjectShare[] }>(`/projects/${encodeURIComponent(projectSlug)}/shares`).then(r => r.data),

    create: (projectSlug: string, data: { label?: string; expires_days?: number | null }) =>
      req<{ data: import('./types').ProjectShare }>(`/projects/${encodeURIComponent(projectSlug)}/shares`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

    delete: (projectSlug: string, shareId: string) =>
      req<{ ok: boolean }>(`/projects/${encodeURIComponent(projectSlug)}/shares/${encodeURIComponent(shareId)}`, { method: 'DELETE' }),
  },

  public: {
    getProject: (token: string) =>
      req<{ data: import('./types').PublicProjectData }>(`/public/project/${encodeURIComponent(token)}`).then(r => r.data),
  },
};
