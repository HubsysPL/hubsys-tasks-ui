import {
  Task,
  TaskNote,
  Sprint,
  Stats,
  Project,
  TeamMember,
  AuthUser,
  MemberRole,
  ProjectStatus,
  ApiKey,
  CreatedApiKey,
  SearchResult,
  AuthProvidersConfig,
  FlowNotificationPreferences,
  OrganizationSummary,
  OrganizationMember,
  OrganizationRole,
  UserIdentitySummary,
  PendingInvitation,
  ProjectShare,
  PublicProjectData,
} from './types';

const BASE = '/api';
const API_KEY_STORAGE = 'tasks_api_key';
const ACTIVE_ORG_STORAGE = 'tasks_active_organization';

function getApiKey(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const fromLs = window.localStorage?.getItem(API_KEY_STORAGE);
    if (fromLs) return fromLs;
  } catch {}
  const w = window as unknown as { __TASKS_API_KEY__?: string };
  if (w.__TASKS_API_KEY__) return w.__TASKS_API_KEY__;
  try {
    const url = new URL(window.location.href);
    const fromQuery = url.searchParams.get('key');
    if (fromQuery) {
      window.localStorage?.setItem(API_KEY_STORAGE, fromQuery);
      url.searchParams.delete('key');
      window.history.replaceState({}, '', url.toString());
      return fromQuery;
    }
  } catch {}
  return null;
}

export function setApiKey(key: string) {
  try { window.localStorage?.setItem(API_KEY_STORAGE, key); } catch {}
}

export function clearApiKey() {
  try { window.localStorage?.removeItem(API_KEY_STORAGE); } catch {}
}

export function getActiveOrganizationId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage?.getItem(ACTIVE_ORG_STORAGE) || null;
  } catch {
    return null;
  }
}

export function setActiveOrganizationId(orgId: string | null) {
  if (typeof window === 'undefined') return;
  try {
    if (orgId) {
      window.localStorage?.setItem(ACTIVE_ORG_STORAGE, orgId);
    } else {
      window.localStorage?.removeItem(ACTIVE_ORG_STORAGE);
    }
  } catch {}
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const apiKey = getApiKey();
  const activeOrg = getActiveOrganizationId();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    ...((init?.headers as Record<string, string>) || {}),
  };
  if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
  if (activeOrg && !headers['X-Organization']) headers['X-Organization'] = activeOrg;

  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.message || err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  listTasks: (project?: string) =>
    req<{ data: Task[] }>(`/tasks${project && project !== 'null' ? `?project=${encodeURIComponent(project)}` : ''}`).then(r => r.data),

  getTask: (id: string) =>
    req<{ data: Task & { notes: TaskNote[] } }>(`/tasks/${encodeURIComponent(id)}`).then(r => r.data),

  createTask: (data: Partial<Task>) =>
    req<{ data: Task }>(`/tasks`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

  updateTask: (id: string, data: Partial<Task>) =>
    req<{ data: Task }>(`/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }).then(r => r.data),

  reorderTasks: (taskIds: string[], sprintId: string | null) =>
    req<{ ok: boolean; data: Task[] }>(`/tasks/reorder`, {
      method: 'POST',
      body: JSON.stringify({ task_ids: taskIds, sprint_id: sprintId }),
    }).then(r => r.data),

  deleteTask: (id: string) =>
    req<{ ok: boolean }>(`/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  sprints: {
    list: (project?: string) =>
      req<{ data: Sprint[] }>(`/sprints${project && project !== 'null' ? `?project=${encodeURIComponent(project)}` : ''}`).then(r => r.data),

    create: (data: { project?: string; project_id?: string; name: string; goal?: string | null; starts_at?: string | null; ends_at?: string | null }) =>
      req<{ data: Sprint }>(`/sprints`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

    update: (id: string, data: Partial<{ name: string; goal: string | null; starts_at: string | null; ends_at: string | null }>) =>
      req<{ data: Sprint }>(`/sprints/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }).then(r => r.data),

    start: (id: string) =>
      req<{ data: Sprint }>(`/sprints/${encodeURIComponent(id)}/start`, { method: 'POST' }).then(r => r.data),

    complete: (id: string, moveIncompleteTo?: string | null) =>
      req<{ data: Sprint }>(`/sprints/${encodeURIComponent(id)}/complete`, {
        method: 'POST',
        body: JSON.stringify({ move_incomplete_to: moveIncompleteTo ?? 'backlog' }),
      }).then(r => r.data),

    delete: (id: string) =>
      req<{ ok: boolean }>(`/sprints/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  },

  addNote: (id: string, note: string) =>
    req<{ data: TaskNote }>(`/tasks/${encodeURIComponent(id)}/notes`, { method: 'POST', body: JSON.stringify({ note }) }).then(r => r.data),

  editNote: (id: string, noteId: number | string, note: string) =>
    req<{ data: TaskNote }>(`/tasks/${encodeURIComponent(id)}/notes/${encodeURIComponent(String(noteId))}`, { method: 'PATCH', body: JSON.stringify({ note }) }).then(r => r.data),

  deleteNote: (id: string, noteId: number | string) =>
    req<{ ok: boolean }>(`/tasks/${encodeURIComponent(id)}/notes/${encodeURIComponent(String(noteId))}`, { method: 'DELETE' }),

  createSubtask: (parentId: string, data: { title: string; description?: string; priority?: string; tags?: string }) =>
    req<{ data: Task }>(`/tasks/${encodeURIComponent(parentId)}/subtasks`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

  linkTask: (src: string, target_id: string, type: 'blocks' | 'blocked_by' | 'relates_to' | 'duplicates') =>
    req<{ data: unknown }>(`/tasks/${encodeURIComponent(src)}/links`, { method: 'POST', body: JSON.stringify({ target_id, type }) }).then(r => r.data),

  unlinkTask: (src: string, target: string, type?: string) =>
    req<{ data: unknown }>(`/tasks/${encodeURIComponent(src)}/links/${encodeURIComponent(target)}${type ? `?type=${encodeURIComponent(type)}` : ''}`, { method: 'DELETE' }).then(r => r.data),

  logTime: (id: string, minutes: number, note?: string) =>
    req<{ data: unknown }>(`/tasks/${encodeURIComponent(id)}/time`, { method: 'POST', body: JSON.stringify({ minutes, note }) }).then(r => r.data),

  getTime: (id: string) =>
    req<{ data: { entries: Array<{ id: number | string; minutes: number; note: string | null; agent_name: string; started_at: string }>; summary: { total: number; n: number } } }>(`/tasks/${encodeURIComponent(id)}/time`).then(r => r.data),

  assign: (id: string, member: string) =>
    req<{ data: Task }>(`/tasks/${encodeURIComponent(id)}/assign`, { method: 'POST', body: JSON.stringify({ member }) }).then(r => r.data),

  unassign: (id: string, memberId: number | string) =>
    req<{ data: Task }>(`/tasks/${encodeURIComponent(id)}/assign/${encodeURIComponent(String(memberId))}`, { method: 'DELETE' }).then(r => r.data),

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

  updateMember: (id: number | string, data: { name?: string; role?: MemberRole }) =>
    req<{ data: TeamMember }>(`/members/${encodeURIComponent(String(id))}`, { method: 'PATCH', body: JSON.stringify(data) }).then(r => r.data),

  deleteMember: (id: number | string) =>
    req<{ data: { id: number | string; deleted: boolean } }>(`/members/${encodeURIComponent(String(id))}`, { method: 'DELETE' }).then(r => r.data),

  organizations: {
    list: () =>
      req<{ data: OrganizationSummary[] }>(`/organizations`).then(r => r.data),

    create: (data: { name: string; slug?: string }) =>
      req<{ data: OrganizationSummary }>(`/organizations`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

    members: (organizationId: string) =>
      req<{ data: OrganizationMember[] }>(`/organizations/${encodeURIComponent(organizationId)}/members`).then(r => r.data),

    addMember: (organizationId: string, data: { email?: string; user_id?: string; role: OrganizationRole }) =>
      req<{ ok: boolean }>(`/organizations/${encodeURIComponent(organizationId)}/members`, { method: 'POST', body: JSON.stringify(data) }),

    removeMember: (organizationId: string, userId: string) =>
      req<{ ok: boolean }>(`/organizations/${encodeURIComponent(organizationId)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
  },

  stats: (project?: string) =>
    req<{ data: Stats }>(`/stats${project && project !== 'null' ? `?project=${encodeURIComponent(project)}` : ''}`).then(r => r.data),

  health: () => req<{ ok: boolean }>(`/health`),

  authProviders: () =>
    req<{ data: AuthProvidersConfig }>(`/auth/providers`).then(r => r.data),

  me: () =>
    req<{ data: AuthUser | null }>(`/auth/me`).then(r => r.data),

  identities: {
    list: () =>
      req<{ data: UserIdentitySummary[] }>(`/auth/identities`).then(r => r.data),

    unlink: (identityId: string) =>
      req<{ ok: boolean }>(`/auth/identities/${encodeURIComponent(identityId)}`, { method: 'DELETE' }),
  },

  login: (redirectUrl?: string) => {
    window.location.href = redirectUrl || `${BASE}/auth/login`;
  },

  logout: () =>
    req<{ ok: boolean }>(`/auth/logout`, { method: 'POST' }).then(r => r.ok),

  attachments: (taskId: string) =>
    req<{ data: Array<{ id: number | string; task_id: string; filename: string; mime_type: string; size_bytes: number; uploaded_by: string; created_at: string }> }>(`/tasks/${encodeURIComponent(taskId)}/attachments`).then(r => r.data),

  uploadAttachment: async (taskId: string, file: File): Promise<{ id: number | string; filename: string; size?: number }> => {
    const apiKey = getApiKey();
    const activeOrg = getActiveOrganizationId();
    const form = new FormData();
    form.append('file', file);
    const headers: Record<string, string> = {};
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
    if (activeOrg) headers['X-Organization'] = activeOrg;
    const res = await fetch(`${BASE}/tasks/${encodeURIComponent(taskId)}/attachments`, {
      method: 'POST',
      headers,
      body: form,
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`Upload nie powiódł się (HTTP ${res.status})`);
    return res.json();
  },

  deleteAttachment: (id: number | string) =>
    req<{ ok: boolean }>(`/attachments/${encodeURIComponent(String(id))}`, { method: 'DELETE' }).then(r => r.ok),

  attachmentDownloadUrl: (id: number | string) => {
    const apiKey = getApiKey();
    const activeOrg = getActiveOrganizationId();
    const url = new URL(`${window.location.origin}${BASE}/attachments/${encodeURIComponent(String(id))}/download`);
    if (apiKey) url.searchParams.set('key', apiKey);
    if (activeOrg) url.searchParams.set('organization', activeOrg);
    return url.toString();
  },

  invitations: {
    list: (projectSlug: string) =>
      req<{ data: Array<{ id: number | string; project_slug: string; invitee_hid: string | null; invitee_email: string | null; role: string; status: string; message: string | null; created_at: string; expires_at: string; inviter_name: string | null }> }>(`/projects/${encodeURIComponent(projectSlug)}/invitations`).then(r => r.data),

    create: (projectSlug: string, data: { hid?: string; email?: string; role?: string; message?: string }) =>
      req<{ data: { id: number | string; token: string; project_slug: string; role: string; expires_at: string } }>(`/projects/${encodeURIComponent(projectSlug)}/invitations`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

    myPending: () =>
      req<{ data: PendingInvitation[] }>(`/invitations/mine`).then(r => r.data),

    accept: (id: number | string) =>
      req<{ data: { id: number | string; status: string; project: string } }>(`/invitations/${encodeURIComponent(String(id))}/accept`, { method: 'POST' }).then(r => r.data),

    decline: (id: number | string) =>
      req<{ data: { id: number | string; status: string } }>(`/invitations/${encodeURIComponent(String(id))}/decline`, { method: 'POST' }).then(r => r.data),

    revoke: (id: number | string) =>
      req<{ data: { id: number | string; deleted: boolean } }>(`/invitations/${encodeURIComponent(String(id))}`, { method: 'DELETE' }).then(r => r.data),
  },

  search: (q: string) =>
    req<{ data: SearchResult }>(`/search?q=${encodeURIComponent(q)}`).then(r => r.data),

  keys: {
    list: () =>
      req<{ data: ApiKey[] }>(`/keys`).then(r => r.data),

    create: (data: { name: string; type?: 'agent' | 'pat'; expires_days?: number | null }) =>
      req<{ data: CreatedApiKey }>(`/keys`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

    revoke: (id: number | string) =>
      req<{ data: ApiKey }>(`/keys/${encodeURIComponent(String(id))}/revoke`, { method: 'POST' }).then(r => r.data),

    delete: (id: number | string) =>
      req<{ ok: boolean }>(`/keys/${encodeURIComponent(String(id))}`, { method: 'DELETE' }),
  },

  shares: {
    list: (projectSlug: string) =>
      req<{ data: ProjectShare[] }>(`/projects/${encodeURIComponent(projectSlug)}/shares`).then(r => r.data),

    create: (projectSlug: string, data: { label?: string; expires_days?: number | null }) =>
      req<{ data: ProjectShare }>(`/projects/${encodeURIComponent(projectSlug)}/shares`, { method: 'POST', body: JSON.stringify(data) }).then(r => r.data),

    delete: (projectSlug: string, shareId: string) =>
      req<{ ok: boolean }>(`/projects/${encodeURIComponent(projectSlug)}/shares/${encodeURIComponent(shareId)}`, { method: 'DELETE' }),
  },

  public: {
    getProject: (token: string) =>
      req<{ data: PublicProjectData }>(`/public/project/${encodeURIComponent(token)}`).then(r => r.data),
  },

  notifications: {
    get: () =>
      req<{ data: FlowNotificationPreferences }>(`/notifications/preferences`).then(r => r.data),

    update: (data: { flow_enabled?: boolean; flow_target?: string | null; flow_events?: string[] }) =>
      req<{ data: FlowNotificationPreferences }>(`/notifications/preferences`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }).then(r => r.data),

    testFlow: () =>
      req<{ ok: boolean; target?: string | null; error?: string }>(`/notifications/flow/test`, {
        method: 'POST',
      }),
  },
};
