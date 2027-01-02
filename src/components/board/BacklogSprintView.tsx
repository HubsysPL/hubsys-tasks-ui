import { useState, useMemo, FormEvent } from 'react';
import {
  Project,
  Sprint,
  Task,
  TaskPriority,
  getColorClasses,
  PRIORITY_META,
  STATUS_META,
} from '../../types';
import {
  formatEstimate,
  formatMemberName,
  formatShortDate,
  parseDeadline,
  toDateTimeLocalValue,
} from '../../utils';
import { renderInlineMd } from '../TaskCard';
import { InlineConfirm } from '../common/InlineConfirm';
import { UserAvatar } from '../common/UserAvatar';

interface Props {
  tasks: Task[];
  sprints: Sprint[];
  projects: Project[];
  defaultProject?: string;
  canWrite: boolean;
  onOpenTask: (task: Task) => void;
  onReorderTasks: (taskIds: string[], sprintId: string | null) => Promise<void>;
  onCreateTask: (data: Partial<Task>) => Promise<Task>;
  onCreateSprint: (data: {
    project?: string;
    name: string;
    goal?: string | null;
    starts_at?: string | null;
    ends_at?: string | null;
  }) => Promise<Sprint>;
  onUpdateSprint: (id: string, data: Partial<{
    name: string;
    goal: string | null;
    starts_at: string | null;
    ends_at: string | null;
  }>) => Promise<Sprint>;
  onStartSprint: (id: string) => Promise<Sprint>;
  onCompleteSprint: (id: string, moveIncompleteTo?: string | null) => Promise<Sprint>;
  onDeleteSprint: (id: string) => Promise<void>;
}

const BACKLOG_CONTAINER = '__backlog__';

const SPRINT_STATUS_BADGE: Record<Sprint['status'], { label: string; cls: string }> = {
  active:    { label: 'Aktywny',   cls: 'bg-blue-100 text-blue-800 border-blue-200' },
  planned:   { label: 'Planowany', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  completed: { label: 'Ukończony', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
};

function sortContainerTasks(list: Task[]): Task[] {
  return [...list].sort((a, b) => {
    const ao = a.sort_order ?? 0;
    const bo = b.sort_order ?? 0;
    if (ao !== bo) return ao - bo;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });
}

function summarizeTasks(list: Task[]) {
  let todo = 0;
  let inProgress = 0;
  let done = 0;
  let estimateMin = 0;
  let doneEstimateMin = 0;

  for (const t of list) {
    const est = t.estimate_min ?? 0;
    estimateMin += est;
    if (t.status === 'DONE') {
      done++;
      doneEstimateMin += est;
    } else if (t.status === 'TODO') {
      todo++;
    } else {
      inProgress++;
    }
  }

  return {
    total: list.length,
    todo,
    inProgress,
    done,
    estimateMin,
    doneEstimateMin,
    progressPct: list.length > 0 ? Math.round((done / list.length) * 100) : 0,
  };
}

export function BacklogSprintView({
  tasks,
  sprints,
  projects,
  defaultProject,
  canWrite,
  onOpenTask,
  onReorderTasks,
  onCreateTask,
  onCreateSprint,
  onUpdateSprint,
  onStartSprint,
  onCompleteSprint,
  onDeleteSprint,
}: Props) {
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Drag & drop state
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [dragOverContainer, setDragOverContainer] = useState<string | null>(null);
  const [dragOverTaskId, setDragOverTaskId] = useState<string | null>(null);

  // Create sprint form
  const [showNewSprint, setShowNewSprint] = useState(false);
  const [newName, setNewName] = useState('');
  const [newGoal, setNewGoal] = useState('');
  const [newProject, setNewProject] = useState('');
  const [newStartsAt, setNewStartsAt] = useState('');
  const [newEndsAt, setNewEndsAt] = useState('');
  const [creatingSprint, setCreatingSprint] = useState(false);

  // Edit sprint state
  const [editingSprintId, setEditingSprintId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editGoal, setEditGoal] = useState('');
  const [editStartsAt, setEditStartsAt] = useState('');
  const [editEndsAt, setEditEndsAt] = useState('');

  // Complete / delete confirmation
  const [completingSprintId, setCompletingSprintId] = useState<string | null>(null);
  const [moveIncompleteTarget, setMoveIncompleteTarget] = useState<string>('backlog');
  const [deletingSprintId, setDeletingSprintId] = useState<string | null>(null);

  // Completed sprints collapsible
  const [showCompleted, setShowCompleted] = useState(false);

  // Quick-add task in backlog or sprint
  const [quickAddContainer, setQuickAddContainer] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickPriority, setQuickPriority] = useState<TaskPriority>('MEDIUM');
  const [quickProject, setQuickProject] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);

  const activeProjects = useMemo(() => projects.filter(p => p.is_active), [projects]);

  const activeSprints = useMemo(() => sprints.filter(s => s.status === 'active'), [sprints]);
  const plannedSprints = useMemo(() => sprints.filter(s => s.status === 'planned'), [sprints]);
  const completedSprints = useMemo(() => sprints.filter(s => s.status === 'completed'), [sprints]);

  const openSprints = useMemo(() => [...activeSprints, ...plannedSprints], [activeSprints, plannedSprints]);

  const tasksByContainer = useMemo(() => {
    const map = new Map<string, Task[]>();
    map.set(BACKLOG_CONTAINER, []);
    for (const s of sprints) {
      map.set(s.id, []);
    }
    for (const t of tasks) {
      const containerKey = t.sprint_id && map.has(t.sprint_id) ? t.sprint_id : BACKLOG_CONTAINER;
      map.get(containerKey)!.push(t);
    }
    for (const [key, list] of map.entries()) {
      map.set(key, sortContainerTasks(list));
    }
    return map;
  }, [tasks, sprints]);

  function openNewSprintForm() {
    const matched = defaultProject
      ? activeProjects.find(p => p.slug.toLowerCase() === defaultProject.toLowerCase())?.slug
      : undefined;
    setNewProject(matched ?? activeProjects[0]?.slug ?? '');
    setNewName(`Sprint ${sprints.length + 1}`);
    setNewGoal('');
    setNewStartsAt('');
    setNewEndsAt('');
    setShowNewSprint(true);
    setError(null);
  }

  async function handleCreateSprint(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim() || creatingSprint) return;
    setCreatingSprint(true);
    setError(null);
    try {
      await onCreateSprint({
        project: newProject || undefined,
        name: newName.trim(),
        goal: newGoal.trim() || null,
        starts_at: newStartsAt || null,
        ends_at: newEndsAt || null,
      });
      setShowNewSprint(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Nie udało się utworzyć sprintu');
    } finally {
      setCreatingSprint(false);
    }
  }

  function startEditSprint(s: Sprint) {
    setEditingSprintId(s.id);
    setEditName(s.name);
    setEditGoal(s.goal || '');
    setEditStartsAt(toDateTimeLocalValue(s.starts_at));
    setEditEndsAt(toDateTimeLocalValue(s.ends_at));
    setError(null);
  }

  async function handleUpdateSprint(e: FormEvent, sprintId: string) {
    e.preventDefault();
    if (!editName.trim()) return;
    setBusyId(sprintId);
    setError(null);
    try {
      await onUpdateSprint(sprintId, {
        name: editName.trim(),
        goal: editGoal.trim() || null,
        starts_at: editStartsAt || null,
        ends_at: editEndsAt || null,
      });
      setEditingSprintId(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Nie udało się zaktualizować sprintu');
    } finally {
      setBusyId(null);
    }
  }

  async function handleStartSprint(sprintId: string) {
    setBusyId(sprintId);
    setError(null);
    try {
      await onStartSprint(sprintId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Nie udało się uruchomić sprintu');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCompleteSprint(sprintId: string) {
    setBusyId(sprintId);
    setError(null);
    try {
      await onCompleteSprint(sprintId, moveIncompleteTarget);
      setCompletingSprintId(null);
      setMoveIncompleteTarget('backlog');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Nie udało się zakończyć sprintu');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteSprint(sprintId: string) {
    setBusyId(sprintId);
    setError(null);
    try {
      await onDeleteSprint(sprintId);
      setDeletingSprintId(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Nie udało się usunąć sprintu');
    } finally {
      setBusyId(null);
    }
  }

  async function moveTaskToContainer(
    taskId: string,
    targetContainer: string,
    beforeTaskId: string | null = null,
  ) {
    if (!canWrite) return;
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;

    const targetSprintId = targetContainer === BACKLOG_CONTAINER ? null : targetContainer;
    if (targetSprintId) {
      const sprint = sprints.find(s => s.id === targetSprintId);
      if (sprint && sprint.project && task.project && sprint.project !== task.project) {
        setError(`Zadanie ${task.key || task.id} należy do projektu ${task.project}, a sprint „${sprint.name}” do projektu ${sprint.project}.`);
        return;
      }
    }

    const currentList = (tasksByContainer.get(targetContainer) || []).filter(t => t.id !== taskId);
    const nextIds = currentList.map(t => t.id);

    if (beforeTaskId && nextIds.includes(beforeTaskId)) {
      const idx = nextIds.indexOf(beforeTaskId);
      nextIds.splice(idx, 0, taskId);
    } else {
      nextIds.push(taskId);
    }

    setError(null);
    try {
      await onReorderTasks(nextIds, targetSprintId);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Nie udało się przenieść zadania');
    }
  }

  async function stepTaskOrder(containerKey: string, taskId: string, delta: -1 | 1) {
    if (!canWrite) return;
    const list = tasksByContainer.get(containerKey) || [];
    const idx = list.findIndex(t => t.id === taskId);
    const nextIdx = idx + delta;
    if (idx < 0 || nextIdx < 0 || nextIdx >= list.length) return;

    const reordered = list.map(t => t.id);
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(nextIdx, 0, moved);

    setError(null);
    try {
      await onReorderTasks(reordered, containerKey === BACKLOG_CONTAINER ? null : containerKey);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Nie udało się zmienić kolejności');
    }
  }

  function handleDragStart(e: React.DragEvent, task: Task) {
    if (!canWrite) return;
    setDragTaskId(task.id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', task.id);
  }

  function handleDragEnd() {
    setDragTaskId(null);
    setDragOverContainer(null);
    setDragOverTaskId(null);
  }

  function handleDropOnContainer(e: React.DragEvent, containerKey: string, beforeTaskId: string | null = null) {
    e.preventDefault();
    e.stopPropagation();
    const id = e.dataTransfer.getData('text/plain') || dragTaskId;
    setDragOverContainer(null);
    setDragOverTaskId(null);
    setDragTaskId(null);
    if (id) {
      void moveTaskToContainer(id, containerKey, beforeTaskId);
    }
  }

  function openQuickAdd(containerKey: string, sprint?: Sprint) {
    setQuickAddContainer(containerKey);
    setQuickTitle('');
    setQuickPriority('MEDIUM');
    const matched = sprint?.project
      || (defaultProject ? activeProjects.find(p => p.slug.toLowerCase() === defaultProject.toLowerCase())?.slug : undefined)
      || activeProjects[0]?.slug
      || '';
    setQuickProject(matched);
  }

  async function handleQuickCreateTask(e: FormEvent, containerKey: string, sprint?: Sprint) {
    e.preventDefault();
    if (!canWrite || !quickTitle.trim() || creatingTask) return;
    setCreatingTask(true);
    setError(null);
    try {
      await onCreateTask({
        title: quickTitle.trim(),
        project: sprint?.project || quickProject,
        priority: quickPriority,
        status: 'TODO',
        sprint_id: containerKey === BACKLOG_CONTAINER ? null : containerKey,
      });
      setQuickTitle('');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Nie udało się utworzyć zadania');
    } finally {
      setCreatingTask(false);
    }
  }

  function renderTaskRow(task: Task, containerKey: string, index: number, totalInContainer: number) {
    const p = projects.find(proj => proj.slug === task.project);
    const pColor = getColorClasses(p?.color || 'slate').active;
    const dl = parseDeadline(task.due_date);
    const isDragging = dragTaskId === task.id;
    const isDropTarget = dragOverTaskId === task.id && dragTaskId !== task.id;

    const compatibleSprints = openSprints.filter(
      s => !s.project || !task.project || s.project === task.project,
    );

    return (
      <div
        key={task.id}
        draggable={canWrite}
        onDragStart={e => handleDragStart(e, task)}
        onDragEnd={handleDragEnd}
        onDragOver={e => {
          if (!canWrite) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverContainer !== containerKey) setDragOverContainer(containerKey);
          if (dragOverTaskId !== task.id) setDragOverTaskId(task.id);
        }}
        onDrop={e => handleDropOnContainer(e, containerKey, task.id)}
        onClick={() => onOpenTask(task)}
        className={`group px-4 py-2.5 flex items-center justify-between gap-3 bg-white hover:bg-slate-50/90 transition-all cursor-pointer border-t border-slate-100 first:border-t-0 ${
          isDragging ? 'opacity-40 bg-blue-50/50' : ''
        } ${isDropTarget ? 'ring-2 ring-inset ring-blue-400 bg-blue-50/40' : ''}`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {canWrite && (
            <span
              className="text-slate-300 group-hover:text-slate-500 cursor-grab active:cursor-grabbing select-none text-sm shrink-0"
              title="Przeciągnij, aby zmienić kolejność lub przenieść między Backlogiem a Sprintem"
              aria-hidden="true"
            >
              ⋮⋮
            </span>
          )}
          <span className={`w-2 h-2 rounded-full shrink-0 ${STATUS_META[task.status]?.dot || 'bg-slate-400'}`} title={STATUS_META[task.status]?.label} />
          <span className="font-mono text-xs font-bold text-slate-600 shrink-0">{task.key || task.id}</span>
          {!defaultProject && (
            <span className={`badge shrink-0 ${pColor}`}>{task.project || 'backlog'}</span>
          )}
          <span
            className={`text-xs sm:text-sm font-semibold truncate ${task.status === 'DONE' ? 'line-through text-slate-400' : 'text-slate-900'}`}
            dangerouslySetInnerHTML={{ __html: renderInlineMd(task.title) }}
          />
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end" onClick={e => e.stopPropagation()}>
          <span className={`badge ${PRIORITY_META[task.priority]?.badge}`}>
            {PRIORITY_META[task.priority]?.label}
          </span>

          <span className={`badge bg-slate-100 border border-slate-200 ${STATUS_META[task.status]?.color}`}>
            {STATUS_META[task.status]?.label}
          </span>

          {task.estimate_min ? (
            <span className="badge bg-slate-100 text-slate-700 border border-slate-200 font-mono">
              ⏱ {formatEstimate(task.estimate_min)}
            </span>
          ) : null}

          {dl && (
            <span className={`badge ${dl.isOverdue ? 'bg-rose-100 text-rose-800 border-rose-200' : dl.isUrgent ? 'bg-amber-100 text-amber-800 border-amber-200' : 'bg-slate-100 text-slate-600'}`}>
              📅 {dl.label}
            </span>
          )}

          {task.assignees && task.assignees.length > 0 && (
            <div className="flex items-center -space-x-1">
              {task.assignees.slice(0, 3).map(a => (
                <UserAvatar key={a.id} name={formatMemberName(a.name)} avatarUrl={a.avatar_url} size="xs" />
              ))}
            </div>
          )}

          {canWrite && (
            <div className="flex items-center gap-1 ml-1">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => void stepTaskOrder(containerKey, task.id, -1)}
                aria-label={`Przesuń ${task.key || task.id} wyżej`}
                title="Przesuń wyżej"
                className="p-1 rounded text-[10px] font-bold text-slate-400 hover:text-slate-800 hover:bg-slate-200/70 disabled:opacity-25 disabled:cursor-not-allowed"
              >
                ↑
              </button>
              <button
                type="button"
                disabled={index === totalInContainer - 1}
                onClick={() => void stepTaskOrder(containerKey, task.id, 1)}
                aria-label={`Przesuń ${task.key || task.id} niżej`}
                title="Przesuń niżej"
                className="p-1 rounded text-[10px] font-bold text-slate-400 hover:text-slate-800 hover:bg-slate-200/70 disabled:opacity-25 disabled:cursor-not-allowed"
              >
                ↓
              </button>
              {compatibleSprints.length > 0 && (
                <select
                  value={task.sprint_id || ''}
                  onChange={e => void moveTaskToContainer(task.id, e.target.value || BACKLOG_CONTAINER)}
                  aria-label={`Przenieś ${task.key || task.id} do sprintu lub backlogu`}
                  title="Przenieś do sprintu lub backlogu"
                  className="text-[11px] font-semibold bg-slate-50 border border-slate-200 rounded-lg px-1.5 py-0.5 text-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/30 max-w-[125px]"
                >
                  <option value="">📥 Backlog</option>
                  {compatibleSprints.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.status === 'active' ? '▶ ' : '○ '}{s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  function renderSprintCard(sprint: Sprint) {
    const sprintTasks = tasksByContainer.get(sprint.id) || [];
    const summary = summarizeTasks(sprintTasks);
    const badge = SPRINT_STATUS_BADGE[sprint.status];
    const isOver = dragOverContainer === sprint.id;
    const isBusy = busyId === sprint.id;
    const otherOpenSprints = openSprints.filter(
      s => s.id !== sprint.id && s.project_id === sprint.project_id,
    );
    const incompleteCount = sprintTasks.filter(t => t.status !== 'DONE').length;

    return (
      <section
        key={sprint.id}
        onDragOver={e => {
          if (!canWrite || sprint.status === 'completed') return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverContainer !== sprint.id) setDragOverContainer(sprint.id);
        }}
        onDragLeave={() => {
          if (dragOverContainer === sprint.id) setDragOverContainer(null);
        }}
        onDrop={e => {
          if (sprint.status === 'completed') return;
          handleDropOnContainer(e, sprint.id, null);
        }}
        className={`card overflow-hidden transition-all ${
          sprint.status === 'active'
            ? 'border-blue-300 shadow-md'
            : 'border-slate-200'
        } ${isOver ? 'ring-2 ring-blue-400 bg-blue-50/30' : ''}`}
      >
        <div className={`px-5 py-3.5 border-b ${sprint.status === 'active' ? 'bg-blue-50/60 border-blue-200' : 'bg-slate-50/80 border-slate-200'}`}>
          {editingSprintId === sprint.id ? (
            <form onSubmit={e => void handleUpdateSprint(e, sprint.id)} className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  placeholder="Nazwa sprintu"
                  className="input !py-1.5 text-xs"
                  required
                  autoFocus
                />
                <input
                  type="datetime-local"
                  value={editStartsAt}
                  onChange={e => setEditStartsAt(e.target.value)}
                  aria-label="Data rozpoczęcia sprintu"
                  className="input !py-1.5 text-xs"
                />
                <input
                  type="datetime-local"
                  value={editEndsAt}
                  onChange={e => setEditEndsAt(e.target.value)}
                  aria-label="Data zakończenia sprintu"
                  className="input !py-1.5 text-xs"
                />
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <input
                  type="text"
                  value={editGoal}
                  onChange={e => setEditGoal(e.target.value)}
                  placeholder="Cel sprintu (opcjonalny)..."
                  className="input !py-1.5 text-xs flex-1 min-w-[200px]"
                />
                <button type="submit" disabled={isBusy || !editName.trim()} className="btn-primary !py-1.5 !px-3 !text-xs">
                  Zapisz
                </button>
                <button type="button" onClick={() => setEditingSprintId(null)} className="btn-ghost !py-1.5 !px-3 !text-xs">
                  Anuluj
                </button>
              </div>
            </form>
          ) : (
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`badge border ${badge.cls}`}>{badge.label}</span>
                  {!defaultProject && sprint.project_prefix && (
                    <span className="badge bg-slate-200/80 text-slate-700 font-mono">{sprint.project_prefix}</span>
                  )}
                  <h3 className="text-sm font-black text-slate-900">{sprint.name}</h3>
                  {(sprint.starts_at || sprint.ends_at) && (
                    <span className="text-[11px] font-mono text-slate-500">
                      📅 {sprint.starts_at ? formatShortDate(sprint.starts_at) : '—'} → {sprint.ends_at ? formatShortDate(sprint.ends_at) : '—'}
                    </span>
                  )}
                </div>
                {sprint.goal && (
                  <p className="text-xs text-slate-600">{sprint.goal}</p>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* 3 kolorowe liczniki wg TAS-5: To Do / In Progress / Done + estymacja */}
                <div className="flex items-center gap-1.5 text-[11px] font-bold" aria-label="Liczniki zadań w sprincie">
                  <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700" title="Do zrobienia">
                    {summary.todo} To Do
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700" title="W toku / Recenzja / Zablokowane">
                    {summary.inProgress} W toku
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700" title="Ukończone">
                    {summary.done} Done
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-mono" title="Łączna estymacja zadań w sprincie">
                    ⏱ {formatEstimate(summary.estimateMin)}
                  </span>
                </div>

                {canWrite && sprint.status === 'planned' && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleStartSprint(sprint.id)}
                    className="btn-primary !py-1 !px-3 !text-xs"
                  >
                    ▶ Rozpocznij sprint
                  </button>
                )}

                {canWrite && sprint.status === 'active' && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      setCompletingSprintId(sprint.id);
                      setMoveIncompleteTarget('backlog');
                    }}
                    className="btn !py-1 !px-3 !text-xs bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    ✓ Zakończ sprint
                  </button>
                )}

                {canWrite && sprint.status !== 'completed' && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => startEditSprint(sprint)}
                    className="btn-ghost !py-1 !px-2.5 !text-xs"
                    title="Edytuj sprint"
                  >
                    Edytuj
                  </button>
                )}

                {canWrite && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setDeletingSprintId(sprint.id)}
                    aria-label={`Usuń sprint ${sprint.name}`}
                    title="Usuń sprint"
                    className="px-2 py-1 rounded-lg text-xs font-bold text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
          )}

          {summary.total > 0 && (
            <div className="mt-2.5 flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${summary.progressPct}%` }}
                />
              </div>
              <span className="text-[10px] font-mono font-bold text-slate-500">{summary.progressPct}%</span>
            </div>
          )}

          {completingSprintId === sprint.id && (
            <div className="mt-3 p-3 rounded-xl bg-white border border-emerald-200 shadow-sm space-y-2.5">
              <div className="text-xs font-bold text-slate-800">
                Zakończyć sprint „{sprint.name}”?{' '}
                <span className="font-normal text-slate-600">
                  Ukończono {summary.done}/{summary.total} zadań.
                  {incompleteCount > 0 && ` ${incompleteCount} nieukończonych zostanie przeniesionych:`}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                {incompleteCount > 0 ? (
                  <select
                    value={moveIncompleteTarget}
                    onChange={e => setMoveIncompleteTarget(e.target.value)}
                    aria-label="Gdzie przenieść nieukończone zadania"
                    className="text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  >
                    <option value="backlog">📥 Przenieś nieukończone do Backlogu</option>
                    {otherOpenSprints.map(other => (
                      <option key={other.id} value={other.id}>
                        🏃 Przenieś do: {other.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-xs text-emerald-700 font-semibold">Wszystkie zadania są ukończone!</span>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setCompletingSprintId(null)}
                    className="btn-ghost !py-1 !px-3 !text-xs"
                  >
                    Anuluj
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleCompleteSprint(sprint.id)}
                    className="btn !py-1 !px-3 !text-xs bg-emerald-600 text-white hover:bg-emerald-700"
                  >
                    {isBusy ? 'Zamykanie...' : 'Potwierdź zakończenie'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {deletingSprintId === sprint.id && (
            <div className="mt-3">
              <InlineConfirm
                message={`Usunąć sprint „${sprint.name}”? Zadania ze sprintu wrócą do Backlogu.`}
                confirmLabel="Usuń sprint"
                busy={isBusy}
                onCancel={() => setDeletingSprintId(null)}
                onConfirm={() => void handleDeleteSprint(sprint.id)}
              />
            </div>
          )}
        </div>

        <div>
          {sprintTasks.length === 0 ? (
            <div className={`px-5 py-6 text-center text-xs transition-colors ${isOver ? 'text-blue-700 font-bold bg-blue-50/40' : 'text-slate-400 italic'}`}>
              {sprint.status === 'completed'
                ? 'Brak przypisanych zadań w tym sprincie.'
                : canWrite
                  ? 'Przeciągnij tutaj zadania z Backlogu, aby zaplanować sprint.'
                  : 'Brak zadań w tym sprincie.'}
            </div>
          ) : (
            sprintTasks.map((t, idx) => renderTaskRow(t, sprint.id, idx, sprintTasks.length))
          )}
        </div>

        {canWrite && sprint.status !== 'completed' && (
          <div className="border-t border-slate-100 bg-slate-50/50 px-4 py-2">
            {quickAddContainer === sprint.id ? (
              <form onSubmit={e => void handleQuickCreateTask(e, sprint.id, sprint)} className="flex items-center gap-2 flex-wrap">
                <input
                  type="text"
                  value={quickTitle}
                  onChange={e => setQuickTitle(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setQuickAddContainer(null);
                    }
                  }}
                  placeholder={`Dodaj zadanie do „${sprint.name}”...`}
                  autoFocus
                  disabled={creatingTask}
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
                <select
                  value={quickPriority}
                  onChange={e => setQuickPriority(e.target.value as TaskPriority)}
                  className={`rounded-lg px-2 py-1 text-xs font-bold ${PRIORITY_META[quickPriority].badge}`}
                >
                  {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as TaskPriority[]).map(pr => (
                    <option key={pr} value={pr} className="bg-white text-slate-800">{PRIORITY_META[pr].label}</option>
                  ))}
                </select>
                <button type="submit" disabled={creatingTask || !quickTitle.trim()} className="btn-primary !py-1 !px-3 !text-xs">
                  Dodaj
                </button>
                <button type="button" onClick={() => setQuickAddContainer(null)} className="btn-ghost !py-1 !px-2 !text-xs">
                  Anuluj
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => openQuickAdd(sprint.id, sprint)}
                className="text-xs font-bold text-slate-500 hover:text-blue-700 transition-colors cursor-pointer"
              >
                ＋ Dodaj zadanie do sprintu
              </button>
            )}
          </div>
        )}
      </section>
    );
  }

  const backlogTasks = tasksByContainer.get(BACKLOG_CONTAINER) || [];
  const backlogSummary = summarizeTasks(backlogTasks);
  const isBacklogOver = dragOverContainer === BACKLOG_CONTAINER;

  return (
    <div className="space-y-4">
      {error && (
        <div role="alert" className="card px-4 py-3 border-rose-300 bg-rose-50 text-rose-700 text-xs font-semibold flex items-center justify-between gap-3">
          <span>⚠ {error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Zamknij komunikat błędu"
            className="text-rose-400 hover:text-rose-700 text-base leading-none px-1"
          >
            ×
          </button>
        </div>
      )}

      {/* Top bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-base font-black text-slate-900">Backlog i Sprinty</h2>
          <p className="text-xs text-slate-500">
            Przeciągaj zadania między Backlogiem a Sprintami lub zmieniaj ich kolejność priorytetową.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={openNewSprintForm}
            className="btn-primary !py-1.5 !px-3.5 !text-xs"
          >
            <span>＋ Nowy sprint</span>
          </button>
        )}
      </div>

      {/* Create Sprint Form */}
      {showNewSprint && canWrite && (
        <form onSubmit={e => void handleCreateSprint(e)} className="card p-4 border-blue-200 bg-blue-50/30 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black uppercase tracking-wider text-blue-800">Utwórz nowy sprint</h3>
            <button type="button" onClick={() => setShowNewSprint(false)} aria-label="Zamknij formularz sprintu" className="text-slate-400 hover:text-slate-700 text-lg leading-none">
              ×
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="label block mb-1">Nazwa sprintu *</label>
              <input
                type="text"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                placeholder="np. Sprint 1 — Wydanie MVP"
                className="input !py-1.5 text-xs bg-white"
                required
                autoFocus
              />
            </div>
            {!defaultProject && (
              <div>
                <label className="label block mb-1">Projekt *</label>
                <select
                  value={newProject}
                  onChange={e => setNewProject(e.target.value)}
                  className="input !py-1.5 text-xs bg-white"
                  required
                >
                  {activeProjects.map(p => (
                    <option key={p.slug} value={p.slug}>{p.prefix} · {p.name}</option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="label block mb-1">Start (opcjonalnie)</label>
              <input
                type="datetime-local"
                value={newStartsAt}
                onChange={e => setNewStartsAt(e.target.value)}
                className="input !py-1.5 text-xs bg-white"
              />
            </div>
            <div>
              <label className="label block mb-1">Koniec (opcjonalnie)</label>
              <input
                type="datetime-local"
                value={newEndsAt}
                onChange={e => setNewEndsAt(e.target.value)}
                className="input !py-1.5 text-xs bg-white"
              />
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              type="text"
              value={newGoal}
              onChange={e => setNewGoal(e.target.value)}
              placeholder="Cel sprintu (co chcemy dostarczyć)..."
              className="input !py-1.5 text-xs bg-white flex-1 min-w-[220px]"
            />
            <button type="submit" disabled={creatingSprint || !newName.trim()} className="btn-primary !py-1.5 !px-4 !text-xs">
              {creatingSprint ? 'Tworzenie...' : 'Utwórz sprint'}
            </button>
            <button type="button" onClick={() => setShowNewSprint(false)} className="btn-ghost !py-1.5 !px-3 !text-xs">
              Anuluj
            </button>
          </div>
        </form>
      )}

      {/* Active & Planned Sprints */}
      {openSprints.length > 0 ? (
        <div className="space-y-4">
          {openSprints.map(renderSprintCard)}
        </div>
      ) : (
        <div className="card p-6 text-center border-dashed border-2 border-slate-200 bg-white/70">
          <p className="text-sm font-bold text-slate-700 mb-1">Brak aktywnych ani planowanych sprintów</p>
          <p className="text-xs text-slate-500 mb-3">
            Utwórz lekki sprint, aby zaplanować najbliższe zadania i śledzić postęp zespołu.
          </p>
          {canWrite && (
            <button type="button" onClick={openNewSprintForm} className="btn-primary !py-1.5 !px-3.5 !text-xs">
              ＋ Utwórz pierwszy sprint
            </button>
          )}
        </div>
      )}

      {/* Backlog Container */}
      <section
        onDragOver={e => {
          if (!canWrite) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverContainer !== BACKLOG_CONTAINER) setDragOverContainer(BACKLOG_CONTAINER);
        }}
        onDragLeave={() => {
          if (dragOverContainer === BACKLOG_CONTAINER) setDragOverContainer(null);
        }}
        onDrop={e => handleDropOnContainer(e, BACKLOG_CONTAINER, null)}
        className={`card overflow-hidden transition-all ${
          isBacklogOver ? 'ring-2 ring-amber-400 bg-amber-50/20' : ''
        }`}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/90 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-base" aria-hidden="true">📥</span>
            <h3 className="text-sm font-black text-slate-900">Backlog</h3>
            <span className="badge bg-slate-200 text-slate-700 font-mono">{backlogSummary.total}</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold">
            <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700">{backlogSummary.todo} To Do</span>
            <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">{backlogSummary.inProgress} W toku</span>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">{backlogSummary.done} Done</span>
            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-mono">
              ⏱ {formatEstimate(backlogSummary.estimateMin)}
            </span>
          </div>
        </div>

        <div>
          {backlogTasks.length === 0 ? (
            <div className={`px-5 py-8 text-center text-xs ${isBacklogOver ? 'text-amber-700 font-bold bg-amber-50/40' : 'text-slate-400 italic'}`}>
              Backlog jest pusty — wszystkie zadania zostały zaplanowane w sprintach lub nie ma jeszcze zadań.
            </div>
          ) : (
            backlogTasks.map((t, idx) => renderTaskRow(t, BACKLOG_CONTAINER, idx, backlogTasks.length))
          )}
        </div>

        {canWrite && (
          <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-2.5">
            {quickAddContainer === BACKLOG_CONTAINER ? (
              <form onSubmit={e => void handleQuickCreateTask(e, BACKLOG_CONTAINER)} className="flex items-center gap-2 flex-wrap">
                <input
                  type="text"
                  value={quickTitle}
                  onChange={e => setQuickTitle(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setQuickAddContainer(null);
                    }
                  }}
                  placeholder="Tytuł nowego zadania do Backlogu..."
                  autoFocus
                  disabled={creatingTask}
                  className="flex-1 min-w-[200px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
                {!defaultProject && (
                  <select
                    value={quickProject}
                    onChange={e => setQuickProject(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    {activeProjects.map(p => (
                      <option key={p.slug} value={p.slug}>{p.prefix} · {p.name}</option>
                    ))}
                  </select>
                )}
                <select
                  value={quickPriority}
                  onChange={e => setQuickPriority(e.target.value as TaskPriority)}
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-bold ${PRIORITY_META[quickPriority].badge}`}
                >
                  {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as TaskPriority[]).map(pr => (
                    <option key={pr} value={pr} className="bg-white text-slate-800">{PRIORITY_META[pr].label}</option>
                  ))}
                </select>
                <button type="submit" disabled={creatingTask || !quickTitle.trim()} className="btn-primary !py-1.5 !px-3 !text-xs">
                  {creatingTask ? 'Dodawanie...' : 'Dodaj'}
                </button>
                <button type="button" onClick={() => setQuickAddContainer(null)} className="btn-ghost !py-1.5 !px-2.5 !text-xs">
                  Anuluj
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => openQuickAdd(BACKLOG_CONTAINER)}
                className="w-full text-left flex items-center gap-2 px-2 py-1 rounded-xl text-xs font-bold text-slate-500 hover:text-blue-700 hover:bg-blue-50/70 transition-colors cursor-pointer"
              >
                <span className="text-sm leading-none">＋</span>
                <span>Dodaj zadanie do Backlogu</span>
              </button>
            )}
          </div>
        )}
      </section>

      {/* Completed Sprints */}
      {completedSprints.length > 0 && (
        <div className="space-y-3 pt-2">
          <button
            type="button"
            onClick={() => setShowCompleted(prev => !prev)}
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
          >
            <span>{showCompleted ? '▾' : '▸'}</span>
            <span>Zakończone sprinty ({completedSprints.length})</span>
          </button>
          {showCompleted && (
            <div className="space-y-3">
              {completedSprints.map(renderSprintCard)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
