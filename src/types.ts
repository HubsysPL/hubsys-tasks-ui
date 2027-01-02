export interface TaskNote {
  id: number | string;
  task_id: string;
  note: string;
  created_at: string;
}

export interface Attachment {
  id: number | string;
  task_id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
}

export interface Task {
  id: string;
  key?: string;
  project: string;
  sprint_id?: string | null;
  sprint_name?: string | null;
  sort_order?: number;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  tags: string | null;
  branch: string | null;
  parent_id?: string | null;
  parent_key?: string | null;
  estimate_min?: number | null;
  due_date?: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  notes?: TaskNote[];
  assignee?: string | null;
  assignees?: Assignee[];
  subtasks?: Task[];
  links_out?: TaskLink[];
  links_in?: TaskLink[];
  time?: { estimate_min: number | null; logged_min: number; entries: number };
  attachments_count?: number;
}

export interface TaskLink {
  link_type: 'blocks' | 'blocked_by' | 'relates_to' | 'duplicates';
  id: string;
  key?: string;
  title?: string;
  status?: TaskStatus;
}

export const LINK_TYPE_META: Record<TaskLink['link_type'], { label: string; arrow: string; color: string }> = {
  blocks:      { label: 'blokuje',         arrow: '→', color: 'bg-rose-100 text-rose-700' },
  blocked_by:  { label: 'blokowany przez', arrow: '←', color: 'bg-rose-100 text-rose-700' },
  relates_to:  { label: 'powiązane',       arrow: '↔', color: 'bg-slate-100 text-slate-700' },
  duplicates:  { label: 'duplikat',        arrow: '=', color: 'bg-amber-100 text-amber-700' },
};

export interface Assignee {
  id: number | string;
  name: string;
  role: string;
  avatar_url?: string | null;
}

export type ProjectStatus = 'planning' | 'active' | 'archived';

export interface Project {
  id?: string;
  slug: string;
  name: string;
  prefix: string;
  color: string;
  is_active: boolean;
  description: string | null;
  status?: ProjectStatus;
  logo_url?: string | null;
  repository_url?: string | null;
  website?: string | null;
  contact_email?: string | null;
  matrix_room_id?: string | null;
  sort_order?: number;
  parent_slug?: string | null;
  sprint_deadline?: string | null;
  task_count: number;
  done_count: number;
}

export type MemberRole = 'lead' | 'member';
export type OrganizationRole = 'owner' | 'admin' | 'member' | 'viewer';

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  plan?: string;
  crf_company_id?: string | null;
  is_personal?: boolean;
  role?: OrganizationRole;
  created_at?: string | null;
}

export interface OrganizationMember {
  id: string;
  name: string;
  email: string | null;
  avatar_url?: string | null;
  role: OrganizationRole;
  joined_at?: string | null;
}

export interface UserIdentitySummary {
  id: string;
  provider: string;
  hid?: string | null;
  email?: string | null;
  created_at?: string | null;
}

export interface AuthProviderOption {
  id: string;
  label: string;
  redirect_url: string;
}

export interface AuthProvidersConfig {
  mode: 'saas' | 'selfhosted';
  open_mode: boolean;
  api_key_login: boolean;
  providers: AuthProviderOption[];
}

export interface FlowNotificationPreferences {
  flow_enabled: boolean;
  flow_target: string | null;
  resolved_target: string | null;
  flow_events: string[];
  available_events: string[];
  hns_configured: boolean;
}

export interface TeamMember {
  id: number | string;
  project_slug: string;
  name: string;
  role: MemberRole;
  task_count: number;
  avatar_url?: string | null;
  email?: string | null;
}

export interface PendingInvitation {
  id: number | string;
  project_slug: string;
  project_name: string;
  project_prefix: string;
  inviter_name: string | null;
  role: string;
  message: string | null;
  created_at?: string;
  expires_at?: string;
}

export interface AuthUser {
  id: number | string;
  name: string;
  email: string | null;
  first_name?: string;
  last_name?: string;
  hid?: string | null;
  wdo_user_id?: number | string | null;
  avatar_url?: string | null;
  role?: string;
  is_superadmin?: boolean;
  team_member_id?: number | null;
  source?: string;
  mode?: 'saas' | 'selfhosted';
  active_organization_id?: string | null;
  organizations?: OrganizationSummary[];
  identities?: UserIdentitySummary[];
  expires_at?: number | null;
}

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'BLOCKED' | 'DONE';

export type TaskPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface ApiKey {
  id: number | string;
  agent_name: string;
  key_prefix: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  expires_at?: string | null;
  is_active?: boolean;
}

export interface CreatedApiKey extends ApiKey {
  token: string;
}

export interface SearchResult {
  tasks: Task[];
  projects: Project[];
  members: TeamMember[];
  tags: Array<{ tag: string; count: number }>;
}

export type SprintStatus = 'planned' | 'active' | 'completed';

export interface SprintCounts {
  total: number;
  todo: number;
  in_progress: number;
  review: number;
  blocked: number;
  done: number;
}

export interface Sprint {
  id: string;
  organization_id?: string;
  project_id: string;
  project?: string | null;
  project_name?: string | null;
  project_prefix?: string | null;
  name: string;
  goal: string | null;
  status: SprintStatus;
  starts_at: string | null;
  ends_at: string | null;
  completed_at: string | null;
  counts: SprintCounts;
  estimate_min: number;
  done_estimate_min: number;
  created_at?: string;
  updated_at?: string;
}

export interface WorkloadItem {
  id: string;
  name: string;
  avatar_url?: string | null;
  total: number;
  todo: number;
  in_progress: number;
  review: number;
  blocked: number;
  done: number;
  estimate_min: number;
}

export interface ActivityLogItem {
  id: string;
  actor_name: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  created_at: string | null;
}

export interface Stats {
  project?: {
    id: string;
    slug: string;
    name: string;
    prefix: string;
    color: string;
  } | null;
  total: number;
  archived?: number;
  completion_rate?: number;
  by_status: Record<string, number>;
  by_project: Record<string, number>;
  by_priority: Record<string, number>;
  estimate?: {
    total_min: number;
    done_min: number;
    remaining_min: number;
  };
  due_summary?: {
    overdue: number;
    due_soon: number;
    on_track: number;
    no_due_date: number;
    overdue_tasks: Task[];
  };
  workload?: WorkloadItem[];
  unassigned_count?: number;
  active_sprint?: Sprint | null;
  recent_activity?: ActivityLogItem[];
  projects?: Project[];
  members?: TeamMember[];
  recent: Task[];
}

export const STATUS_META: Record<TaskStatus, { label: string; color: string; dot: string }> = {
  TODO:        { label: 'Do zrobienia', color: 'text-slate-700',  dot: 'bg-slate-400' },
  IN_PROGRESS: { label: 'W toku',       color: 'text-blue-700',   dot: 'bg-blue-500' },
  REVIEW:      { label: 'Recenzja',     color: 'text-violet-700', dot: 'bg-violet-500' },
  BLOCKED:     { label: 'Zablokowane',  color: 'text-rose-700',   dot: 'bg-rose-500' },
  DONE:        { label: 'Ukończone',    color: 'text-emerald-700', dot: 'bg-emerald-500' },
};

export const PRIORITY_META: Record<TaskPriority, { label: string; badge: string }> = {
  CRITICAL: { label: 'P1 PILNE',  badge: 'bg-rose-100 text-rose-700 border border-rose-200' },
  HIGH:     { label: 'P2 WYSOKI', badge: 'bg-amber-100 text-amber-700 border border-amber-200' },
  MEDIUM:   { label: 'P3 ŚREDNI', badge: 'bg-slate-100 text-slate-700 border border-slate-200' },
  LOW:      { label: 'P4 NISKI',  badge: 'bg-slate-50 text-slate-500 border border-slate-200' },
};

export const STATUS_ORDER: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'REVIEW', 'BLOCKED', 'DONE'];

export const COLOR_CLASSES: Record<string, { active: string; pill: string; dot: string }> = {
  blue:    { active: 'bg-blue-100 text-blue-700 border-blue-200',       pill: 'bg-blue-50 text-blue-700 border-blue-200',       dot: 'bg-blue-500' },
  emerald: { active: 'bg-emerald-100 text-emerald-700 border-emerald-200', pill: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' },
  amber:   { active: 'bg-amber-100 text-amber-700 border-amber-200',    pill: 'bg-amber-50 text-amber-700 border-amber-200',    dot: 'bg-amber-500' },
  violet:  { active: 'bg-violet-100 text-violet-700 border-violet-200', pill: 'bg-violet-50 text-violet-700 border-violet-200', dot: 'bg-violet-500' },
  rose:    { active: 'bg-rose-100 text-rose-700 border-rose-200',       pill: 'bg-rose-50 text-rose-700 border-rose-200',       dot: 'bg-rose-500' },
  slate:   { active: 'bg-slate-200 text-slate-700 border-slate-300',    pill: 'bg-slate-100 text-slate-600 border-slate-200',   dot: 'bg-slate-400' },
  cyan:    { active: 'bg-cyan-100 text-cyan-700 border-cyan-200',       pill: 'bg-cyan-50 text-cyan-700 border-cyan-200',       dot: 'bg-cyan-500' },
  red:     { active: 'bg-red-100 text-red-700 border-red-200',          pill: 'bg-red-50 text-red-700 border-red-200',          dot: 'bg-red-500' },
  orange:  { active: 'bg-orange-100 text-orange-700 border-orange-200', pill: 'bg-orange-50 text-orange-700 border-orange-200', dot: 'bg-orange-500' },
  lime:    { active: 'bg-lime-100 text-lime-700 border-lime-200',       pill: 'bg-lime-50 text-lime-700 border-lime-200',       dot: 'bg-lime-500' },
  teal:    { active: 'bg-teal-100 text-teal-700 border-teal-200',       pill: 'bg-teal-50 text-teal-700 border-teal-200',       dot: 'bg-teal-500' },
  indigo:  { active: 'bg-indigo-100 text-indigo-700 border-indigo-200', pill: 'bg-indigo-50 text-indigo-700 border-indigo-200', dot: 'bg-indigo-500' },
  pink:    { active: 'bg-pink-100 text-pink-700 border-pink-200',       pill: 'bg-pink-50 text-pink-700 border-pink-200',       dot: 'bg-pink-500' },
};

const FALLBACK_COLOR = { active: 'bg-slate-200 text-slate-700 border-slate-300', pill: 'bg-slate-100 text-slate-600 border-slate-200', dot: 'bg-slate-400' };

export function getColorClasses(color: string | null | undefined): { active: string; pill: string; dot: string } {
  return COLOR_CLASSES[color || 'slate'] || FALLBACK_COLOR;
}

export interface ProjectShare {
  id: string;
  project_slug: string;
  token: string;
  label: string | null;
  created_by: string;
  is_active: boolean;
  expires_at: string | null;
  created_at: string;
  is_expired?: boolean;
}

export interface PublicTask {
  id: string;
  key?: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  estimate_min: number | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface PublicProjectSummary {
  total: number;
  done: number;
  in_progress: number;
  review: number;
  todo: number;
  blocked: number;
  percent: number;
  total_estimate_hours: number;
}

export interface PublicProjectData {
  share: {
    label: string;
    created_at: string;
    expires_at: string | null;
  };
  project: {
    slug: string;
    name: string;
    prefix: string;
    description: string | null;
    color: string;
    status: string;
    logo_url?: string | null;
    website?: string | null;
  };
  summary: PublicProjectSummary;
  tasks: PublicTask[];
}
