import { Task, PRIORITY_META, PROJECT_COLORS } from '../types';

const STATUS_COLORS: Record<string, string> = {
  TODO: 'border-l-slate-400',
  IN_PROGRESS: 'border-l-blue-500',
  REVIEW: 'border-l-violet-500',
  BLOCKED: 'border-l-rose-500',
  DONE: 'border-l-emerald-500 opacity-60',
};

interface Props {
  task: Task;
  onClick: () => void;
  onDragStart: (e: React.DragEvent) => void;
  onDragEnd: () => void;
  isDragging?: boolean;
}

export function TaskCard({ task, onClick, onDragStart, onDragEnd, isDragging }: Props) {
  const priority = PRIORITY_META[task.priority] || PRIORITY_META.MEDIUM;
  const projectClass = PROJECT_COLORS[task.project] || 'bg-slate-100 text-slate-700 border-slate-200';
  const statusBorder = STATUS_COLORS[task.status] || 'border-l-slate-400';
  const tags = (task.tags || '').split(',').map(t => t.trim()).filter(Boolean);
  const assignees = task.assignees || [];

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onClick}
      className={`card cursor-pointer p-3 border-l-4 ${statusBorder} hover:shadow-md hover:-translate-y-0.5 transition-all ${isDragging ? 'opacity-30' : ''}`}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <span className="badge bg-slate-100 text-slate-700 font-mono">{task.id}</span>
        <span className={`badge ${projectClass}`}>{task.project}</span>
      </div>
      <h3 className="text-sm font-bold text-slate-900 leading-snug mb-2 line-clamp-2">{task.title}</h3>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className={`badge ${priority.badge}`}>{priority.label}</span>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {tags.slice(0, 3).map(t => (
              <span key={t} className="badge bg-slate-50 text-slate-500 border border-slate-200">#{t}</span>
            ))}
          </div>
        )}
      </div>
      {assignees.length > 0 && (
        <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-1">
          {assignees.map(a => (
            <span key={a.id} className="badge bg-blue-50 text-blue-700 border border-blue-200">
              👤 {a.name}{a.role !== 'member' ? ` (${a.role})` : ''}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
