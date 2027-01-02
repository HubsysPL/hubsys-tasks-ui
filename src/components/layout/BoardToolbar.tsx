import { AuthUser, Project, Stats, TeamMember } from '../../types';
import { formatMemberName, parseDeadline } from '../../utils';

export type WorkspaceViewMode = 'board' | 'backlog' | 'list' | 'summary';

interface Props {
  viewMode: WorkspaceViewMode;
  onViewModeChange: (mode: WorkspaceViewMode) => void;
  quickPriority: string;
  onPriorityChange: (priority: string) => void;
  quickAssignee: string;
  onAssigneeChange: (assignee: string) => void;
  members: TeamMember[];
  currentUser?: AuthUser | null;
  myTasksCount?: number;
  filteredCount: number;
  canWrite: boolean;
  activeProject?: Project | null;
  stats?: Stats | null;
  onShareProject?: (project: Project) => void;
  onReload?: () => void;
}

export function BoardToolbar({
  viewMode,
  onViewModeChange,
  quickPriority,
  onPriorityChange,
  quickAssignee,
  onAssigneeChange,
  members,
  currentUser,
  myTasksCount,
  filteredCount,
  canWrite,
  activeProject,
  stats,
  onShareProject,
  onReload,
}: Props) {
  const hasFilters = quickPriority !== 'all' || quickAssignee !== 'all';
  const myName = currentUser ? formatMemberName(currentUser.name) : null;
  const isMyTasksActive = Boolean(myName && quickAssignee === myName);
  const memberHasMe = Boolean(myName && members.some(m => formatMemberName(m.name) === myName));
  const done = stats?.by_status.DONE || 0;
  const progressPct = stats && stats.total > 0 ? Math.round((done / stats.total) * 100) : 0;
  const sprintDeadline = activeProject?.sprint_deadline ? parseDeadline(activeProject.sprint_deadline) : null;

  return (
    <div className="bg-white border-b border-slate-200">
      <div className="max-w-[1800px] mx-auto px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl flex-wrap">
            <button
              type="button"
              onClick={() => onViewModeChange('board')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'board'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>📋 Tablica</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('backlog')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'backlog'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>🏃 Backlog i Sprinty</span>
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
              <span>📑 Lista</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('summary')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                viewMode === 'summary'
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>📊 Podsumowanie</span>
            </button>
          </div>

          {stats && stats.total > 0 && (
            <div
              className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700"
              title={`Postęp: ${done}/${stats.total} (${progressPct}%)`}
            >
              <div className="w-16 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="font-mono text-emerald-600 font-bold">{done}/{stats.total}</span>
              <span className="text-slate-400 text-[10px]">({progressPct}%)</span>
            </div>
          )}

          {sprintDeadline && (
            <div
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-semibold ${
                sprintDeadline.isOverdue
                  ? 'bg-rose-50 border-rose-200 text-rose-800 animate-pulse'
                  : sprintDeadline.isUrgent
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-indigo-50 border-indigo-200 text-indigo-800'
              }`}
              title={`Koniec sprintu: ${sprintDeadline.formattedDate}`}
            >
              <span>⏳</span>
              <span>
                Sprint: <strong className="font-bold">{sprintDeadline.label}</strong>
              </span>
            </div>
          )}

          {!canWrite && (
            <span className="badge bg-amber-100 text-amber-800 border border-amber-200 text-[11px]">
              👁 Tryb tylko do odczytu (Viewer)
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {myName && (
            <button
              type="button"
              onClick={() => onAssigneeChange(isMyTasksActive ? 'all' : myName)}
              aria-pressed={isMyTasksActive}
              title={isMyTasksActive ? 'Pokaż zadania wszystkich osób' : `Pokaż tylko zadania przypisane do: ${myName}`}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                isMyTasksActive
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border-slate-200 hover:border-blue-200'
              }`}
            >
              <span aria-hidden="true">🙋</span>
              <span>Moje zadania</span>
              {typeof myTasksCount === 'number' && (
                <span
                  className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full ${
                    isMyTasksActive ? 'bg-blue-500 text-white' : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {myTasksCount}
                </span>
              )}
            </button>
          )}

          <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Filtruj:</span>
          <select
            value={quickPriority}
            onChange={e => onPriorityChange(e.target.value)}
            aria-label="Filtruj po priorytecie"
            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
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
            aria-label="Filtruj po przypisanej osobie"
            className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
          >
            <option value="all">Wszyscy przypisani</option>
            {myName && !memberHasMe && (
              <option value={myName}>⭐ {myName} (Ja)</option>
            )}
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

          {activeProject && onShareProject && (
            <button
              type="button"
              onClick={() => onShareProject(activeProject)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200/80 transition-colors cursor-pointer"
              title="Udostępnij podgląd projektu dla klienta (link RODO)"
            >
              <span>🔗</span>
              <span>Udostępnij</span>
            </button>
          )}

          {onReload && (
            <button
              type="button"
              onClick={onReload}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer"
              title="Odśwież zadania"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
