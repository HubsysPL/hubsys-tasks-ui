import { useState } from 'react';
import {
  Project,
  Task,
  TaskPriority,
  TaskStatus,
  getColorClasses,
  STATUS_META,
  STATUS_ORDER,
  PRIORITY_META,
} from '../../types';
import { formatMemberName, parseDeadline } from '../../utils';
import { renderInlineMd } from '../TaskCard';
import { UserAvatar } from '../common/UserAvatar';

interface Props {
  tasks: Task[];
  projects: Project[];
  canWrite: boolean;
  onOpen: (task: Task) => void;
  onUpdate: (id: string, data: Partial<Task>) => Promise<void>;
}

const STATUS_SELECT_CLASSES: Record<TaskStatus, string> = {
  TODO:        'bg-slate-100 text-slate-700 border-slate-200',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 border-blue-200',
  REVIEW:      'bg-violet-50 text-violet-700 border-violet-200',
  BLOCKED:     'bg-rose-50 text-rose-700 border-rose-200',
  DONE:        'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const PRIORITY_ORDER: TaskPriority[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export function TaskListView({ tasks, projects, canWrite, onOpen, onUpdate }: Props) {
  const [optimistic, setOptimistic] = useState<Record<string, Partial<Task>>>({});
  const [savingFields, setSavingFields] = useState<Record<string, boolean>>({});
  const [inlineError, setInlineError] = useState<string | null>(null);

  async function updateInline(task: Task, data: Partial<Task>, field: 'status' | 'priority') {
    if (!canWrite) return;
    const fieldKey = `${task.id}:${field}`;
    setInlineError(null);
    setSavingFields(prev => ({ ...prev, [fieldKey]: true }));
    setOptimistic(prev => ({ ...prev, [task.id]: { ...prev[task.id], ...data } }));

    try {
      await onUpdate(task.id, data);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Nieznany błąd zapisu';
      setInlineError(`Nie udało się zaktualizować zadania ${task.key || task.id}: ${msg}`);
    } finally {
      setOptimistic(prev => {
        const current = prev[task.id];
        if (!current) return prev;
        const rest = { ...current };
        for (const key of Object.keys(data) as Array<keyof Task>) {
          delete rest[key];
        }
        const next = { ...prev };
        if (Object.keys(rest).length === 0) {
          delete next[task.id];
        } else {
          next[task.id] = rest;
        }
        return next;
      });
      setSavingFields(prev => {
        const next = { ...prev };
        delete next[fieldKey];
        return next;
      });
    }
  }

  return (
    <div className="space-y-3">
      {inlineError && (
        <div
          role="alert"
          className="card px-4 py-3 border-rose-300 bg-rose-50 text-rose-700 text-xs font-semibold flex items-center justify-between gap-3"
        >
          <span>⚠ {inlineError}</span>
          <button
            type="button"
            onClick={() => setInlineError(null)}
            aria-label="Zamknij komunikat błędu"
            className="text-rose-400 hover:text-rose-700 text-base leading-none px-1"
          >
            ×
          </button>
        </div>
      )}

      <div className="card bg-white border border-slate-200 shadow-sm rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-bold">
              <tr>
                <th className="py-3 px-4 w-28">ID</th>
                <th className="py-3 px-4 w-28">Projekt</th>
                <th className="py-3 px-4">Tytuł zadania</th>
                <th className="py-3 px-4 w-36">Status</th>
                <th className="py-3 px-4 w-32">Priorytet</th>
                <th className="py-3 px-4 w-40">Termin / Deadline</th>
                <th className="py-3 px-4 w-40">Przypisani</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tasks.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 font-medium">
                    Brak zadań spełniających kryteria
                  </td>
                </tr>
              ) : (
                tasks.map(t => {
                  const p = projects.find(proj => proj.slug === t.project);
                  const pColor = getColorClasses(p?.color || 'slate').active;
                  const dl = parseDeadline(t.due_date);
                  const effectiveStatus = optimistic[t.id]?.status ?? t.status;
                  const effectivePriority = optimistic[t.id]?.priority ?? t.priority;
                  const statusSaving = Boolean(savingFields[`${t.id}:status`]);
                  const prioritySaving = Boolean(savingFields[`${t.id}:priority`]);
                  const statusClasses = STATUS_SELECT_CLASSES[effectiveStatus] || 'bg-slate-100 text-slate-700 border-slate-200';
                  const priorityClasses = PRIORITY_META[effectivePriority]?.badge || 'bg-slate-100 text-slate-700 border border-slate-200';

                  return (
                    <tr
                      key={t.id}
                      onClick={() => onOpen(t)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-700">
                        {t.key || t.id}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`badge ${pColor}`}>{t.project || 'backlog'}</span>
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 text-sm">
                        <div className="flex items-center gap-2">
                          {t.parent_id && <span className="text-slate-400 text-xs" title={`Subtask: ${t.parent_key || t.parent_id}`}>↳</span>}
                          <span dangerouslySetInnerHTML={{ __html: renderInlineMd(t.title) }} />
                        </div>
                        {t.tags && (
                          <div className="flex gap-1 mt-1 flex-wrap">
                            {t.tags.split(',').map(tag => (
                              <span key={tag} className="text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.2 rounded font-mono">
                                #{tag.trim()}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4" onClick={e => e.stopPropagation()}>
                        {canWrite ? (
                          <div className="relative inline-flex items-center">
                            <span
                              aria-hidden="true"
                              className={`w-1.5 h-1.5 rounded-full pointer-events-none absolute left-2.5 ${STATUS_META[effectiveStatus]?.dot || 'bg-slate-400'}`}
                            />
                            <select
                              value={effectiveStatus}
                              disabled={statusSaving}
                              aria-label={`Zmień status zadania ${t.key || t.id}`}
                              onChange={e => void updateInline(t, { status: e.target.value as TaskStatus }, 'status')}
                              className={`text-[11px] font-bold border rounded-lg pl-5 pr-2 py-1 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:opacity-60 disabled:cursor-wait ${statusClasses}`}
                              title="Zmień status"
                            >
                              {STATUS_ORDER.map(status => (
                                <option key={status} value={status} className="bg-white text-slate-800">
                                  {STATUS_META[status].label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <span className={`badge ${STATUS_META[t.status]?.color} bg-slate-100 border border-slate-200`}>
                            <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${STATUS_META[t.status]?.dot}`} />
                            {STATUS_META[t.status]?.label || t.status}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4" onClick={e => e.stopPropagation()}>
                        {canWrite ? (
                          <select
                            value={effectivePriority}
                            disabled={prioritySaving}
                            aria-label={`Zmień priorytet zadania ${t.key || t.id}`}
                            onChange={e => void updateInline(t, { priority: e.target.value as TaskPriority }, 'priority')}
                            className={`text-[11px] font-bold rounded-lg px-2 py-1 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:opacity-60 disabled:cursor-wait ${priorityClasses}`}
                            title="Zmień priorytet"
                          >
                            {PRIORITY_ORDER.map(priority => (
                              <option key={priority} value={priority} className="bg-white text-slate-800">
                                {PRIORITY_META[priority].label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className={`badge ${PRIORITY_META[t.priority]?.badge}`}>
                            {PRIORITY_META[t.priority]?.label || t.priority}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {dl ? (
                          <span className={`badge ${dl.isOverdue ? 'bg-rose-100 text-rose-800 border-rose-300 font-bold' : dl.isUrgent ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
                            📅 {dl.label}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {t.assignees && t.assignees.length > 0 ? (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {t.assignees.map(a => (
                              <span key={a.id} className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded-md">
                                <UserAvatar name={a.name} avatarUrl={a.avatar_url} size="xs" />
                                <span>{formatMemberName(a.name)}</span>
                              </span>
                            ))}
                          </div>
                        ) : t.assignee ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded-md">
                            <UserAvatar name={t.assignee} size="xs" />
                            <span>{formatMemberName(t.assignee)}</span>
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
