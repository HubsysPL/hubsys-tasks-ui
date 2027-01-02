import {
  ActivityLogItem,
  Project,
  Stats,
  Task,
  TaskPriority,
  TaskStatus,
  PRIORITY_META,
  STATUS_META,
  STATUS_ORDER,
} from '../../types';
import {
  formatEstimate,
  formatMemberName,
  formatShortDate,
  formatShortDateTime,
  parseDeadline,
} from '../../utils';
import { UserAvatar } from '../common/UserAvatar';

interface Props {
  stats: Stats | null;
  activeProject: Project | null;
  onOpenTask: (task: Task) => void;
  onOpenBacklog: () => void;
  onFilterByAssignee: (memberName: string) => void;
}

const PRIORITY_BAR_COLOR: Record<TaskPriority, string> = {
  CRITICAL: 'bg-rose-500',
  HIGH:     'bg-amber-500',
  MEDIUM:   'bg-slate-400',
  LOW:      'bg-slate-300',
};

const STATUS_STROKE_COLOR: Record<TaskStatus, string> = {
  TODO:        '#94a3b8',
  IN_PROGRESS: '#3b82f6',
  REVIEW:      '#8b5cf6',
  BLOCKED:     '#f43f5e',
  DONE:        '#10b981',
};

const ACTION_LABELS: Record<string, string> = {
  'task.created':      'Utworzył(a) zadanie',
  'task.updated':      'Zaktualizował(a) zadanie',
  'task.deleted':      'Usunął/ęła zadanie',
  'task.archived':     'Zarchiwizował(a) zadanie',
  'task.unarchived':   'Przywrócił(a) zadanie z archiwum',
  'task.assigned':     'Przypisał(a) osobę do zadania',
  'task.unassigned':   'Usunął/ęła przypisanie',
  'task.note_added':   'Dodał(a) notatkę do zadania',
  'task.note_updated': 'Zaktualizował(a) notatkę',
  'task.note_deleted': 'Usunął/ęła notatkę',
  'task.linked':       'Powiązał(a) zadania',
  'task.unlinked':     'Usunął/ęła powiązanie zadań',
  'task.time_logged':  'Zalogował(a) czas pracy',
  'tasks.reordered':   'Zmienił(a) kolejność / sprint zadań',
  'sprint.created':    'Utworzył(a) sprint',
  'sprint.updated':    'Zaktualizował(a) sprint',
  'sprint.started':    'Rozpoczął/ęła sprint',
  'sprint.completed':  'Zakończył(a) sprint',
  'sprint.deleted':    'Usunął/ęła sprint',
  'project.created':   'Utworzył(a) projekt',
  'project.updated':   'Zaktualizował(a) projekt',
};

function describeActivityDetail(log: ActivityLogItem): string {
  const after = log.after || {};
  const before = log.before || {};
  const key = typeof after.key === 'string' ? after.key : typeof before.key === 'string' ? before.key : null;
  const name = typeof after.name === 'string' ? after.name : typeof before.name === 'string' ? before.name : null;
  const title = typeof after.title === 'string' ? after.title : typeof before.title === 'string' ? before.title : null;

  if (key && title) return `${key}: ${title}`;
  if (key) return key;
  if (name) return `„${name}”`;
  if (typeof after.minutes === 'number') return `${after.minutes} min`;
  if (typeof after.task_count === 'number') return `${after.task_count} zadań`;
  return '';
}

export function ProjectSummaryView({
  stats,
  activeProject,
  onOpenTask,
  onOpenBacklog,
  onFilterByAssignee,
}: Props) {
  if (!stats) {
    return (
      <div className="card p-10 text-center text-slate-400 text-sm font-medium">
        Brak danych podsumowania.
      </div>
    );
  }

  const total = stats.total || 0;
  const done = stats.by_status.DONE || 0;
  const inProgress = (stats.by_status.IN_PROGRESS || 0) + (stats.by_status.REVIEW || 0);
  const blocked = stats.by_status.BLOCKED || 0;
  const completionRate = stats.completion_rate ?? (total > 0 ? Math.round((done / total) * 100) : 0);

  const est = stats.estimate ?? { total_min: 0, done_min: 0, remaining_min: 0 };
  const due = stats.due_summary ?? { overdue: 0, due_soon: 0, on_track: 0, no_due_date: 0, overdue_tasks: [] };
  const workload = stats.workload ?? [];
  const unassigned = stats.unassigned_count ?? 0;
  const recentActivity = stats.recent_activity ?? [];
  const activeSprint = stats.active_sprint ?? null;

  // SVG Donut chart segments
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;
  const donutSegments = STATUS_ORDER.map(status => {
    const count = stats.by_status[status] || 0;
    const fraction = total > 0 ? count / total : 0;
    const length = fraction * circumference;
    const segment = {
      status,
      count,
      length,
      offset: offsetAcc,
      color: STATUS_STROKE_COLOR[status],
    };
    offsetAcc += length;
    return segment;
  }).filter(s => s.count > 0);

  const priorityOrder: TaskPriority[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-base font-black text-slate-900">
            Podsumowanie: {activeProject ? `${activeProject.prefix} · ${activeProject.name}` : 'Wszystkie projekty'}
          </h2>
          <p className="text-xs text-slate-500">
            Bieżący przegląd postępu, priorytetów, terminów, obciążenia zespołu i aktywności.
          </p>
        </div>
        {activeSprint && (
          <button
            type="button"
            onClick={onOpenBacklog}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs font-bold text-blue-800 transition-colors cursor-pointer"
          >
            <span>🏃 Aktywny sprint: {activeSprint.name}</span>
            <span className="font-mono text-[11px] bg-white px-1.5 py-0.5 rounded-md border border-blue-200">
              {activeSprint.counts.done}/{activeSprint.counts.total}
            </span>
          </button>
        )}
      </div>

      {/* 4 KPI cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Postęp realizacji</span>
            <span className="text-xs font-mono font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              {completionRate}%
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {done} <span className="text-sm font-semibold text-slate-400">/ {total} ukończonych</span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${completionRate}%` }} />
          </div>
        </div>

        <div className="card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">W toku &amp; Blokady</span>
            {blocked > 0 && (
              <span className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                {blocked} zablokowanych
              </span>
            )}
          </div>
          <div className="text-2xl font-black text-blue-700">
            {inProgress} <span className="text-sm font-semibold text-slate-400">aktywnych</span>
          </div>
          <p className="text-xs text-slate-500">
            W realizacji: <strong>{stats.by_status.IN_PROGRESS || 0}</strong> · Recenzja: <strong>{stats.by_status.REVIEW || 0}</strong> · Do zrobienia: <strong>{stats.by_status.TODO || 0}</strong>
          </p>
        </div>

        <div className={`card p-4 space-y-2 ${due.overdue > 0 ? 'border-rose-200 bg-rose-50/30' : ''}`}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Terminy / Deadline</span>
            {due.due_soon > 0 && (
              <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                {due.due_soon} wkrótce
              </span>
            )}
          </div>
          <div className={`text-2xl font-black ${due.overdue > 0 ? 'text-rose-700' : 'text-slate-900'}`}>
            {due.overdue} <span className="text-sm font-semibold text-slate-400">po terminie</span>
          </div>
          <p className="text-xs text-slate-500">
            W terminie: <strong>{due.on_track}</strong> · Bez terminu: <strong>{due.no_due_date}</strong>
          </p>
        </div>

        <div className="card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Estymacja nakładu</span>
            <span className="text-[11px] font-mono text-slate-500">⏱</span>
          </div>
          <div className="text-2xl font-black text-slate-900 font-mono">
            {formatEstimate(est.remaining_min)} <span className="text-sm font-sans font-semibold text-slate-400">pozostało</span>
          </div>
          <p className="text-xs text-slate-500">
            Łącznie: <strong className="font-mono">{formatEstimate(est.total_min)}</strong> · Ukończono: <strong className="font-mono text-emerald-700">{formatEstimate(est.done_min)}</strong>
          </p>
        </div>
      </div>

      {/* Charts Row: Status Donut + Priority Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card p-5 space-y-4">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Podział według statusów</h3>
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="relative w-32 h-32 shrink-0">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" role="img" aria-label={`Wykres statusów: ${completionRate}% ukończonych`}>
                <circle cx="60" cy="60" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="14" />
                {donutSegments.map(seg => (
                  <circle
                    key={seg.status}
                    cx="60"
                    cy="60"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="14"
                    strokeDasharray={`${seg.length} ${circumference}`}
                    strokeDashoffset={-seg.offset}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-black text-slate-900">{completionRate}%</span>
                <span className="text-[10px] font-bold uppercase text-slate-400">Done</span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2.5">
              {STATUS_ORDER.map(status => {
                const count = stats.by_status[status] || 0;
                const pct = total > 0 ? Math.round((count / total) * 100) : 0;
                return (
                  <div key={status} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 font-bold text-slate-700">
                        <span className={`w-2 h-2 rounded-full ${STATUS_META[status].dot}`} />
                        <span>{STATUS_META[status].label}</span>
                      </span>
                      <span className="font-mono text-slate-600 font-bold">
                        {count} <span className="text-slate-400 font-normal">({pct}%)</span>
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full ${STATUS_META[status].dot} transition-all`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="card p-5 space-y-4">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Podział według priorytetów</h3>
          <div className="space-y-3.5 pt-1">
            {priorityOrder.map(priority => {
              const count = stats.by_priority[priority] || 0;
              const pct = total > 0 ? Math.round((count / total) * 100) : 0;
              return (
                <div key={priority} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className={`badge ${PRIORITY_META[priority].badge}`}>{PRIORITY_META[priority].label}</span>
                    <span className="font-mono font-bold text-slate-700">
                      {count} <span className="text-slate-400 font-normal">({pct}%)</span>
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full ${PRIORITY_BAR_COLOR[priority]} transition-all`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {activeSprint && (
            <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap">
              <div className="text-xs">
                <span className="font-bold text-slate-700">Aktywny sprint: {activeSprint.name}</span>
                {activeSprint.ends_at && (
                  <span className="text-slate-400 ml-2 font-mono">do {formatShortDate(activeSprint.ends_at)}</span>
                )}
              </div>
              <button
                type="button"
                onClick={onOpenBacklog}
                className="text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
              >
                Przejdź do Sprintu →
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Workload + Overdue + Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Team Workload */}
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Obciążenie zespołu</h3>
            {unassigned > 0 && (
              <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                {unassigned} nieprzypisanych
              </span>
            )}
          </div>

          {workload.length === 0 ? (
            <p className="text-xs text-slate-400 italic py-4">Brak przypisanych zadań w tym zakresie.</p>
          ) : (
            <div className="space-y-3">
              {workload.map(member => {
                const cleanName = formatMemberName(member.name);
                const donePct = member.total > 0 ? (member.done / member.total) * 100 : 0;
                const activePct = member.total > 0 ? ((member.in_progress + member.review) / member.total) * 100 : 0;
                const blockedPct = member.total > 0 ? (member.blocked / member.total) * 100 : 0;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => onFilterByAssignee(cleanName)}
                    className="w-full text-left p-2 -mx-2 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer space-y-1.5"
                    title={`Filtruj zadania przypisane do: ${cleanName}`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 min-w-0">
                        <UserAvatar name={cleanName} avatarUrl={member.avatar_url} size="xs" />
                        <span className="font-bold text-slate-800 truncate">{cleanName}</span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">
                        <strong className="text-slate-800">{member.total}</strong> zad.
                        {member.estimate_min > 0 && ` · ${formatEstimate(member.estimate_min)}`}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden flex">
                      {donePct > 0 && <div className="h-full bg-emerald-500" style={{ width: `${donePct}%` }} />}
                      {activePct > 0 && <div className="h-full bg-blue-500" style={{ width: `${activePct}%` }} />}
                      {blockedPct > 0 && <div className="h-full bg-rose-500" style={{ width: `${blockedPct}%` }} />}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Overdue Tasks */}
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Zaległe zadania</h3>
            <span className={`badge font-mono ${due.overdue > 0 ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-700'}`}>
              {due.overdue}
            </span>
          </div>

          {due.overdue_tasks.length === 0 ? (
            <div className="py-6 text-center text-xs text-emerald-700 bg-emerald-50/50 rounded-xl border border-emerald-100 font-semibold">
              ✓ Brak zaległych zadań — wszystko na czas!
            </div>
          ) : (
            <ul className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
              {due.overdue_tasks.map(task => {
                const dl = parseDeadline(task.due_date);
                return (
                  <li key={task.id}>
                    <button
                      type="button"
                      onClick={() => onOpenTask(task)}
                      className="w-full text-left p-2.5 rounded-xl border border-rose-200/80 bg-rose-50/40 hover:bg-rose-50 transition-colors cursor-pointer space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold text-slate-700">{task.key || task.id}</span>
                        <span className={`badge ${PRIORITY_META[task.priority]?.badge}`}>{PRIORITY_META[task.priority]?.label}</span>
                      </div>
                      <p className="text-xs font-bold text-slate-900 line-clamp-2">{task.title}</p>
                      {dl && (
                        <p className="text-[11px] font-semibold text-rose-700">
                          📅 {dl.label} ({dl.formattedDate})
                        </p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Recent Activity Stream from AuditLog */}
        <div className="card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">Ostatnia aktywność</h3>
            <span className="text-[10px] font-mono text-slate-400">AuditLog</span>
          </div>

          {recentActivity.length === 0 ? (
            <p className="text-xs text-slate-400 italic py-4">Brak zarejestrowanych zdarzeń.</p>
          ) : (
            <ul className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
              {recentActivity.map(log => {
                const detail = describeActivityDetail(log);
                return (
                  <li key={log.id} className="flex items-start gap-2.5 text-xs pb-2.5 border-b border-slate-100 last:border-b-0 last:pb-0">
                    <span className="w-2 h-2 rounded-full bg-blue-500 mt-1.5 shrink-0" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="text-slate-700 leading-snug">
                        <strong className="text-slate-900">{formatMemberName(log.actor_name) || 'System'}</strong>{' '}
                        <span>{ACTION_LABELS[log.action] || log.action}</span>
                        {detail && <span className="font-mono text-[11px] text-slate-600"> · {detail}</span>}
                      </p>
                      <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                        {formatShortDateTime(log.created_at)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
