import { TeamMember } from '../../types';
import { formatMemberName } from '../../utils';

interface Props {
  viewMode: 'board' | 'list';
  onViewModeChange: (mode: 'board' | 'list') => void;
  quickPriority: string;
  onPriorityChange: (priority: string) => void;
  quickAssignee: string;
  onAssigneeChange: (assignee: string) => void;
  members: TeamMember[];
  filteredCount: number;
  canWrite: boolean;
}

export function BoardToolbar({
  viewMode,
  onViewModeChange,
  quickPriority,
  onPriorityChange,
  quickAssignee,
  onAssigneeChange,
  members,
  filteredCount,
  canWrite,
}: Props) {
  const hasFilters = quickPriority !== 'all' || quickAssignee !== 'all';

  return (
    <div className="bg-white border-b border-slate-200">
      <div className="max-w-[1800px] mx-auto px-4 py-2 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => onViewModeChange('board')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'board'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>📋 Tablica Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('list')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'list'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>📑 Lista / Backlog</span>
            </button>
          </div>

          {!canWrite && (
            <span className="badge bg-amber-100 text-amber-800 border border-amber-200 text-[11px]">
              👁 Tryb tylko do odczytu (Viewer)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Filtruj:</span>
          <select
            value={quickPriority}
            onChange={e => onPriorityChange(e.target.value)}
            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 focus:outline-hidden focus:border-blue-500"
          >
            <option value="all">Wszystkie priorytety</option>
            <option value="CRITICAL">🔴 P1 PILNE</option>
            <option value="HIGH">🟠 P2 WYSOKI</option>
            <option value="MEDIUM">🟡 P3 ŚREDNI</option>
            <option value="LOW">⚪ P4 NISKI</option>
          </select>

          <select
            value={quickAssignee}
            onChange={e => onAssigneeChange(e.target.value)}
            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 focus:outline-hidden focus:border-blue-500"
          >
            <option value="all">Wszyscy przypisani</option>
            {members.map(m => (
              <option key={m.id} value={formatMemberName(m.name)}>
                👤 {formatMemberName(m.name)}
              </option>
            ))}
          </select>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                onPriorityChange('all');
                onAssigneeChange('all');
              }}
              className="text-xs text-rose-600 hover:text-rose-800 font-bold ml-1 hover:underline cursor-pointer"
            >
              Wyczyść filtry
            </button>
          )}

          <span className="text-xs font-mono font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
            {filteredCount} zadań
          </span>
        </div>
      </div>
    </div>
  );
}
