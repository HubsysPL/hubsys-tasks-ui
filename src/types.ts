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
}

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'BLOCKED' | 'DONE';

export type TaskPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface Stats {
  total: number;
  by_status: Record<string, number>;
  by_project: Record<string, number>;
  by_priority: Record<string, number>;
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
  HUBSYS: 'bg-blue-100 text-blue-700 border-blue-200',
  NEXA: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  OFFERINO: 'bg-amber-100 text-amber-700 border-amber-200',
  PORTAL: 'bg-violet-100 text-violet-700 border-violet-200',
  STREAM: 'bg-rose-100 text-rose-700 border-rose-200',
  INFRA: 'bg-slate-200 text-slate-700 border-slate-300',
  FLOW: 'bg-cyan-100 text-cyan-700 border-cyan-200',
};
