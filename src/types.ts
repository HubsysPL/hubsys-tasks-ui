export interface TaskNote {
  id: number;
  task_id: string;
  note: string;
  created_at: string;
}

export interface Task {
  id: string;
  project: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  tags: string | null;
  branch: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  notes?: TaskNote[];
  assignees?: Assignee[];
}

export interface Assignee {
  id: number;
  name: string;
  role: string;
}

export type ProjectStatus = 'planning' | 'active' | 'archived';

export interface Project {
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
  task_count: number;
  done_count: number;
}

export type MemberRole = 'lead' | 'member';

export interface TeamMember {
  id: number;
  project_slug: string;
  name: string;
  role: MemberRole;
  task_count: number;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  first_name?: string;
  last_name?: string;
  hid?: string | null;
}

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'BLOCKED' | 'DONE';

export type TaskPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface Stats {
  total: number;
  by_status: Record<string, number>;
  by_project: Record<string, number>;
  by_priority: Record<string, number>;
  projects?: Project[];
  members?: TeamMember[];
  recent: Task[];
}

export const STATUS_META: Record<TaskStatus, { label: string; color: string; dot: string }> = {
  TODO:        { label: 'Do zrobienia', color: 'text-slate-700',  dot: 'bg-slate-400' },
  IN_PROGRESS: { label: 'W toku',       color: 'text-blue-700',   dot: 'bg-blue-500' },
  REVIEW:      { label: 'Recenzja',     color: 'text-violet-700', dot: 'bg-violet-500' },
  BLOCKED:     { label: 'Zablokowane',  color: 'text-rose-700',   dot: 'bg-rose-500' },
  DONE:        { label: 'Ukończone',    color: 'text-emerald-700',dot: 'bg-emerald-500' },
};

export const PRIORITY_META: Record<TaskPriority, { label: string; badge: string }> = {
  CRITICAL: { label: 'P1 PILNE',  badge: 'bg-rose-100 text-rose-700 border border-rose-200' },
  HIGH:     { label: 'P2 WYSOKI', badge: 'bg-amber-100 text-amber-700 border border-amber-200' },
  MEDIUM:   { label: 'P3 ŚREDNI', badge: 'bg-slate-100 text-slate-700 border border-slate-200' },
  LOW:      { label: 'P4 NISKI',  badge: 'bg-slate-50 text-slate-500 border border-slate-200' },
};

export const STATUS_ORDER: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'REVIEW', 'BLOCKED', 'DONE'];

export const PROJECT_COLORS: Record<string, string> = {
  hubsys: 'bg-blue-100 text-blue-700 border-blue-200',
  nexa: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  offerino: 'bg-amber-100 text-amber-700 border-amber-200',
  portal: 'bg-violet-100 text-violet-700 border-violet-200',
  stream: 'bg-rose-100 text-rose-700 border-rose-200',
  infra: 'bg-slate-200 text-slate-700 border-slate-300',
  flow: 'bg-cyan-100 text-cyan-700 border-cyan-200',
};
