import { Project, Task, getColorClasses, STATUS_META, PRIORITY_META } from '../../types';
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

export function TaskListView({ tasks, projects, canWrite, onOpen, onUpdate }: Props) {
  async function updateInline(task: Task, data: Partial<Task>) {
    if (!canWrite) return;
    await onUpdate(task.id, data);
  }

  return (
    <div className="card bg-white border border-slate-200 shadow-sm rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-bold">
            <tr>
              <th className="py-3 px-4 w-28">ID</th>
              <th className="py-3 px-4 w-28">Projekt</th>
              <th className="py-3 px-4">Tytuł zadania</th>
              <th className="py-3 px-4 w-32">Status</th>
              <th className="py-3 px-4 w-28">Priorytet</th>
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
                        <select
                          value={t.status}
                          onChange={e => void updateInline(t, { status: e.target.value as Task['status'] })}
                          className="text-[11px] font-bold bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-700 focus:outline-hidden focus:border-blue-500"
                          title="Zmień status"
                        >
                          {Object.keys(STATUS_META).map(status => (
                            <option key={status} value={status}>{STATUS_META[status as Task['status']].label}</option>
                          ))}
                        </select>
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
                          value={t.priority}
                          onChange={e => void updateInline(t, { priority: e.target.value as Task['priority'] })}
                          className="text-[11px] font-bold bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-700 focus:outline-hidden focus:border-blue-500"
                          title="Zmień priorytet"
                        >
                          {Object.keys(PRIORITY_META).map(priority => (
                            <option key={priority} value={priority}>{PRIORITY_META[priority as Task['priority']].label}</option>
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
  );
}
