import { Task, Project, PRIORITY_META, getColorClasses } from '../types';
import { formatMemberName, parseDeadline } from '../utils';

// Inline markdown dla tytulow (bezpieczny: najpierw escape)
export function renderInlineMd(text?: string): string {
  if (!text) return '';
  let s = String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  s = s.replace(/`([^`\n]+)`/g, '<code class="px-1 py-0.5 rounded bg-slate-100 text-[0.9em]">$1</code>');
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
  s = s.replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
  return s;
}

const STATUS_COLORS: Record<string, string> = {
  TODO: 'border-l-slate-400',
  IN_PROGRESS: 'border-l-blue-500',
  REVIEW: 'border-l-violet-500',
  BLOCKED: 'border-l-rose-500',
  DONE: 'border-l-emerald-500 opacity-60',
};

interface Props {
  task: Task;
  projects: Project[];
  onClick: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  isDragging?: boolean;
}

export function TaskCard({ task, projects, onClick, onDragStart, onDragEnd, isDragging }: Props) {
  const priority = PRIORITY_META[task.priority] || PRIORITY_META.MEDIUM;
  const project = projects.find(p => p.slug === task.project);
  const projectClass = getColorClasses(project?.color || 'slate').active;
  const statusBorder = STATUS_COLORS[task.status] || 'border-l-slate-400';
  const tags = (task.tags || '').split(',').map(t => t.trim()).filter(Boolean);
  const assignees = task.assignees || [];
  const subtasks = task.subtasks || [];
  const subDone = subtasks.filter(s => s.status === 'DONE').length;
  const linksOut = task.links_out || [];
  const linksIn = task.links_in || [];
  const blocksCount = linksOut.filter(l => l.link_type === 'blocks').length;
  const blockedByCount = linksIn.filter(l => l.link_type === 'blocks').length;
  const timeLogged = task.time?.logged_min || 0;
  const hasParent = !!task.parent_id;
  const attCount = task.attachments_count ?? 0;

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onClick}
      className={`card cursor-pointer p-3 border-l-4 ${statusBorder} hover:shadow-md hover:-translate-y-0.5 transition-all ${isDragging ? 'opacity-30' : ''}`}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="flex items-center gap-1">
          {hasParent && <span className="text-slate-400 text-xs" title={`Subtask: ${task.parent_id}`}>↳</span>}
          <span className="badge bg-slate-100 text-slate-700 font-mono">{task.id}</span>
        </div>
        <span className={`badge ${projectClass}`}>{task.project}</span>
      </div>
      <h3 className="text-sm font-bold text-slate-900 leading-snug mb-2 line-clamp-2" dangerouslySetInnerHTML={{ __html: renderInlineMd(task.title) }} />
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className={`badge ${priority.badge}`}>{priority.label}</span>
        <div className="flex flex-wrap gap-1">
          {subtasks.length > 0 && (
            <span className="badge bg-cyan-50 text-cyan-700 border border-cyan-200" title={`${subDone}/${subtasks.length} subtasków ukończone`}>
              ⊟ {subDone}/{subtasks.length}
            </span>
          )}
          {timeLogged > 0 && (
            <span className="badge bg-emerald-50 text-emerald-700 border border-emerald-200" title="Zalogowany czas">
              ⏱ {timeLogged}min
            </span>
          )}
          {blocksCount > 0 && (
            <span className="badge bg-rose-50 text-rose-700 border border-rose-200" title="Blokuje">
              → {blocksCount}
            </span>
          )}
          {blockedByCount > 0 && (
            <span className="badge bg-amber-50 text-amber-700 border border-amber-200" title="Blokowany przez">
              ← {blockedByCount}
            </span>
          )}
          {attCount > 0 && (
            <span className="badge bg-violet-50 text-violet-700 border border-violet-200" title={`${attCount} ${attCount === 1 ? 'załącznik' : attCount < 5 ? 'załączniki' : 'załączników'}`}>
              📎 {attCount}
            </span>
          )}
          {task.due_date && (() => {
            const dl = parseDeadline(task.due_date);
            if (!dl) return null;
            const badgeCls = dl.isOverdue 
              ? 'bg-rose-100 text-rose-800 border-rose-300 font-bold animate-pulse'
              : dl.isUrgent
              ? 'bg-amber-100 text-amber-800 border-amber-300 font-bold'
              : 'bg-indigo-50 text-indigo-700 border-indigo-200';
            return (
              <span className={`badge ${badgeCls}`} title={`Termin: ${dl.formattedDate} (${dl.label})`}>
                📅 {dl.label}
              </span>
            );
          })()}
          {tags.length > 0 && tags.slice(0, 2).map(t => (
            <span key={t} className="badge bg-slate-50 text-slate-500 border border-slate-200">#{t}</span>
          ))}
        </div>
      </div>
      {assignees.length > 0 && (
        <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
          <span className="text-[10px] text-slate-400 font-medium">Przydział:</span>
          <div className="flex items-center -space-x-1.5 ml-auto">
            {assignees.map(a => {
              const cleanName = formatMemberName(a.name);
              const initials = cleanName.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase() || '👤';
              return (
                <div
                  key={a.id}
                  className="w-6 h-6 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold text-[10px] flex items-center justify-center border-2 border-white shadow-sm ring-1 ring-slate-100 shrink-0"
                  title={`${cleanName}${a.role !== 'member' ? ` (${a.role})` : ''}`}
                >
                  {initials}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
