import { useState, useMemo, FormEvent } from 'react';
import {
  AuthUser,
  Project,
  Task,
  TaskPriority,
  TaskStatus,
  TeamMember,
  getColorClasses,
  STATUS_META,
  STATUS_ORDER,
  PRIORITY_META,
} from '../../types';
import {
  formatEstimate,
  formatMemberName,
  parseDeadline,
  toDateTimeLocalValue,
} from '../../utils';
import { renderInlineMd } from '../TaskCard';
import { UserAvatar } from '../common/UserAvatar';

interface Props {
  tasks: Task[];
  projects: Project[];
  members: TeamMember[];
  currentUser?: AuthUser | null;
  defaultProject?: string;
  canWrite: boolean;
  onOpen: (task: Task) => void;
  onUpdate: (id: string, data: Partial<Task>) => Promise<void>;
  onCreate: (data: Partial<Task>) => Promise<Task>;
  onAssign: (id: string, memberName: string) => Promise<Task>;
  onUnassign: (id: string, memberId: number | string) => Promise<Task>;
}

type SortKey = 'key' | 'project' | 'title' | 'status' | 'priority' | 'estimate_min' | 'due_date' | 'assignee';
type InlineField = 'status' | 'priority' | 'estimate_min' | 'due_date' | 'assignee';

const STATUS_SELECT_CLASSES: Record<TaskStatus, string> = {
  TODO:        'bg-slate-100 text-slate-700 border-slate-200',
  IN_PROGRESS: 'bg-blue-50 text-blue-700 border-blue-200',
  REVIEW:      'bg-violet-50 text-violet-700 border-violet-200',
  BLOCKED:     'bg-rose-50 text-rose-700 border-rose-200',
  DONE:        'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const PRIORITY_ORDER: TaskPriority[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

function getPrimaryAssigneeName(task: Task): string {
  if (task.assignees && task.assignees.length > 0) {
    return formatMemberName(task.assignees[0].name);
  }
  return task.assignee ? formatMemberName(task.assignee) : '';
}

export function TaskListView({
  tasks,
  projects,
  members,
  currentUser,
  defaultProject,
  canWrite,
  onOpen,
  onUpdate,
  onCreate,
  onAssign,
  onUnassign,
}: Props) {
  const [optimistic, setOptimistic] = useState<Record<string, Partial<Task>>>({});
  const [savingFields, setSavingFields] = useState<Record<string, boolean>>({});
  const [inlineError, setInlineError] = useState<string | null>(null);

  // Sorting state
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Inline editors state
  const [editingEstimateId, setEditingEstimateId] = useState<string | null>(null);
  const [estimateDraft, setEstimateDraft] = useState('');
  const [editingDueDateId, setEditingDueDateId] = useState<string | null>(null);
  const [dueDateDraft, setDueDateDraft] = useState('');
  const [assigningTaskId, setAssigningTaskId] = useState<string | null>(null);

  // Inline quick-create state
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickProject, setQuickProject] = useState('');
  const [quickPriority, setQuickPriority] = useState<TaskPriority>('MEDIUM');
  const [quickEstimate, setQuickEstimate] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);

  const activeProjects = useMemo(() => projects.filter(p => p.is_active), [projects]);

  const assigneeCandidates = useMemo(() => {
    const map = new Map<string, TeamMember>();
    members.forEach(m => {
      const clean = formatMemberName(m.name);
      if (!map.has(clean)) {
        map.set(clean, { ...m, name: clean });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  }, [members]);

  function toggleSort(key: SortKey) {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir('asc');
    } else if (sortDir === 'asc') {
      setSortDir('desc');
    } else {
      setSortKey(null);
      setSortDir('asc');
    }
  }

  const sortedTasks = useMemo(() => {
    if (!sortKey) return tasks;
    const dir = sortDir === 'asc' ? 1 : -1;

    return [...tasks].sort((a, b) => {
      switch (sortKey) {
        case 'key':
          return (a.key || a.id).localeCompare(b.key || b.id, 'pl', { numeric: true }) * dir;
        case 'project':
          return (a.project || '').localeCompare(b.project || '', 'pl', { sensitivity: 'base' }) * dir;
        case 'title':
          return (a.title || '').localeCompare(b.title || '', 'pl', { sensitivity: 'base' }) * dir;
        case 'status':
          return (STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)) * dir;
        case 'priority':
          return (PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority)) * dir;
        case 'estimate_min': {
          const av = a.estimate_min;
          const bv = b.estimate_min;
          const aEmpty = av === null || av === undefined;
          const bEmpty = bv === null || bv === undefined;
          if (aEmpty && bEmpty) return 0;
          if (aEmpty) return 1;
          if (bEmpty) return -1;
          return (av - bv) * dir;
        }
        case 'due_date': {
          const at = a.due_date ? new Date(a.due_date).getTime() : NaN;
          const bt = b.due_date ? new Date(b.due_date).getTime() : NaN;
          const aEmpty = Number.isNaN(at);
          const bEmpty = Number.isNaN(bt);
          if (aEmpty && bEmpty) return 0;
          if (aEmpty) return 1;
          if (bEmpty) return -1;
          return (at - bt) * dir;
        }
        case 'assignee': {
          const aa = getPrimaryAssigneeName(a);
          const ba = getPrimaryAssigneeName(b);
          if (!aa && !ba) return 0;
          if (!aa) return 1;
          if (!ba) return -1;
          return aa.localeCompare(ba, 'pl', { sensitivity: 'base' }) * dir;
        }
        default:
          return 0;
      }
    });
  }, [tasks, sortKey, sortDir]);

  async function updateInline(task: Task, data: Partial<Task>, field: InlineField) {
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

  async function commitEstimate(task: Task, currentEstimate: number | null | undefined) {
    setEditingEstimateId(null);
    const trimmed = estimateDraft.trim();
    const parsed = trimmed === '' ? null : Number(trimmed);
    if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) {
      setInlineError('Estymacja musi być liczbą nieujemną (w minutach).');
      return;
    }
    const normalizedCurrent = currentEstimate ?? null;
    if (parsed === normalizedCurrent) return;
    await updateInline(task, { estimate_min: parsed }, 'estimate_min');
  }

  async function commitDueDate(task: Task, value: string | null) {
    setEditingDueDateId(null);
    const normalizedCurrent = toDateTimeLocalValue(task.due_date) || null;
    const normalizedNext = value ? value.trim() : null;
    if (normalizedNext === normalizedCurrent) return;
    await updateInline(task, { due_date: normalizedNext }, 'due_date');
  }

  async function handleInlineAssign(task: Task, memberName: string) {
    if (!canWrite || !memberName) return;
    const fieldKey = `${task.id}:assignee`;
    setAssigningTaskId(null);
    setInlineError(null);
    setSavingFields(prev => ({ ...prev, [fieldKey]: true }));
    try {
      await onAssign(task.id, memberName);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Nieznany błąd przydziału';
      setInlineError(`Nie udało się przypisać osoby do zadania ${task.key || task.id}: ${msg}`);
    } finally {
      setSavingFields(prev => {
        const next = { ...prev };
        delete next[fieldKey];
        return next;
      });
    }
  }

  async function handleInlineUnassign(task: Task, memberId: number | string) {
    if (!canWrite) return;
    const fieldKey = `${task.id}:assignee`;
    setInlineError(null);
    setSavingFields(prev => ({ ...prev, [fieldKey]: true }));
    try {
      await onUnassign(task.id, memberId);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Nieznany błąd usuwania przydziału';
      setInlineError(`Nie udało się usunąć przypisania z zadania ${task.key || task.id}: ${msg}`);
    } finally {
      setSavingFields(prev => {
        const next = { ...prev };
        delete next[fieldKey];
        return next;
      });
    }
  }

  function openQuickAdd() {
    const matchedDefault = defaultProject
      ? activeProjects.find(p => p.slug.toLowerCase() === defaultProject.toLowerCase())?.slug
      : undefined;
    setQuickProject(matchedDefault ?? activeProjects[0]?.slug ?? '');
    setQuickPriority('MEDIUM');
    setQuickTitle('');
    setQuickEstimate('');
    setShowQuickAdd(true);
  }

  async function handleQuickCreate(e: FormEvent) {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!canWrite || !title || creatingTask) return;

    const estTrimmed = quickEstimate.trim();
    const estimateMin = estTrimmed === '' ? null : Number(estTrimmed);
    if (estimateMin !== null && (!Number.isFinite(estimateMin) || estimateMin < 0)) {
      setInlineError('Estymacja musi być liczbą nieujemną (w minutach).');
      return;
    }

    setCreatingTask(true);
    setInlineError(null);
    try {
      await onCreate({
        title,
        project: quickProject,
        priority: quickPriority,
        status: 'TODO',
        estimate_min: estimateMin,
      });
      setQuickTitle('');
      setQuickEstimate('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Nieznany błąd tworzenia zadania';
      setInlineError(`Nie udało się utworzyć zadania: ${msg}`);
    } finally {
      setCreatingTask(false);
    }
  }

  function renderSortHeader(label: string, key: SortKey, extraClass = '') {
    const active = sortKey === key;
    const ariaSort: 'ascending' | 'descending' | 'none' = active
      ? sortDir === 'asc'
        ? 'ascending'
        : 'descending'
      : 'none';

    return (
      <th className={`py-3 px-4 ${extraClass}`} aria-sort={ariaSort}>
        <button
          type="button"
          onClick={() => toggleSort(key)}
          className={`inline-flex items-center gap-1 uppercase tracking-wider font-bold transition-colors cursor-pointer group ${
            active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <span>{label}</span>
          <span
            aria-hidden="true"
            className={`text-[10px] ${active ? 'opacity-100' : 'opacity-30 group-hover:opacity-70'}`}
          >
            {active ? (sortDir === 'asc' ? '↑' : '↓') : '↕'}
          </span>
        </button>
      </th>
    );
  }

  const currentUserName = currentUser ? formatMemberName(currentUser.name) : null;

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
                {renderSortHeader('ID', 'key', 'w-28')}
                {renderSortHeader('Projekt', 'project', 'w-28')}
                {renderSortHeader('Tytuł zadania', 'title')}
                {renderSortHeader('Status', 'status', 'w-36')}
                {renderSortHeader('Priorytet', 'priority', 'w-32')}
                {renderSortHeader('Estymacja', 'estimate_min', 'w-28')}
                {renderSortHeader('Termin / Deadline', 'due_date', 'w-44')}
                {renderSortHeader('Przypisani', 'assignee', 'w-48')}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedTasks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                    Brak zadań spełniających kryteria
                  </td>
                </tr>
              ) : (
                sortedTasks.map(t => {
                  const p = projects.find(proj => proj.slug === t.project);
                  const pColor = getColorClasses(p?.color || 'slate').active;
                  const opt = optimistic[t.id];
                  const effectiveStatus = opt?.status ?? t.status;
                  const effectivePriority = opt?.priority ?? t.priority;
                  const effectiveEstimate = opt && 'estimate_min' in opt ? opt.estimate_min : t.estimate_min;
                  const effectiveDueDate = opt && 'due_date' in opt ? opt.due_date : t.due_date;
                  const dl = parseDeadline(effectiveDueDate);

                  const statusSaving = Boolean(savingFields[`${t.id}:status`]);
                  const prioritySaving = Boolean(savingFields[`${t.id}:priority`]);
                  const estimateSaving = Boolean(savingFields[`${t.id}:estimate_min`]);
                  const dueDateSaving = Boolean(savingFields[`${t.id}:due_date`]);
                  const assigneeSaving = Boolean(savingFields[`${t.id}:assignee`]);

                  const statusClasses = STATUS_SELECT_CLASSES[effectiveStatus] || 'bg-slate-100 text-slate-700 border-slate-200';
                  const priorityClasses = PRIORITY_META[effectivePriority]?.badge || 'bg-slate-100 text-slate-700 border border-slate-200';

                  const assignedNames = new Set(
                    (t.assignees || []).map(a => formatMemberName(a.name).toLowerCase()),
                  );
                  const availableToAssign = assigneeCandidates.filter(
                    m => !assignedNames.has(m.name.toLowerCase()),
                  );
                  const canSelfAssign = Boolean(
                    currentUser && currentUserName && !assignedNames.has(currentUserName.toLowerCase()),
                  );

                  return (
                    <tr
                      key={t.id}
                      onClick={() => onOpen(t)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-bold text-slate-700 whitespace-nowrap">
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
                      <td className="py-3 px-4 whitespace-nowrap" onClick={e => e.stopPropagation()}>
                        {canWrite ? (
                          editingEstimateId === t.id ? (
                            <input
                              type="number"
                              min="0"
                              step="15"
                              value={estimateDraft}
                              disabled={estimateSaving}
                              autoFocus
                              aria-label={`Estymacja zadania ${t.key || t.id} w minutach`}
                              placeholder="min"
                              onChange={e => setEstimateDraft(e.target.value)}
                              onBlur={() => void commitEstimate(t, effectiveEstimate)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void commitEstimate(t, effectiveEstimate);
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setEditingEstimateId(null);
                                }
                              }}
                              className="w-20 text-[11px] font-mono font-bold bg-white border border-blue-400 rounded-lg px-2 py-1 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                            />
                          ) : (
                            <button
                              type="button"
                              disabled={estimateSaving}
                              onClick={() => {
                                setEditingEstimateId(t.id);
                                setEstimateDraft(effectiveEstimate !== null && effectiveEstimate !== undefined ? String(effectiveEstimate) : '');
                              }}
                              aria-label={`Edytuj estymację zadania ${t.key || t.id}`}
                              title="Kliknij, aby ustawić estymację (w minutach)"
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-mono font-semibold border transition-colors disabled:opacity-60 disabled:cursor-wait ${
                                effectiveEstimate
                                  ? 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 border-slate-200'
                                  : 'bg-transparent hover:bg-slate-100 text-slate-400 hover:text-slate-700 border-dashed border-slate-200'
                              }`}
                            >
                              {effectiveEstimate ? `⏱ ${formatEstimate(effectiveEstimate)}` : '+ min'}
                            </button>
                          )
                        ) : effectiveEstimate ? (
                          <span className="badge bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                            ⏱ {formatEstimate(effectiveEstimate)}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap" onClick={e => e.stopPropagation()}>
                        {canWrite ? (
                          editingDueDateId === t.id ? (
                            <div className="flex items-center gap-1">
                              <input
                                type="datetime-local"
                                value={dueDateDraft}
                                disabled={dueDateSaving}
                                autoFocus
                                aria-label={`Termin zadania ${t.key || t.id}`}
                                onChange={e => setDueDateDraft(e.target.value)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void commitDueDate(t, dueDateDraft || null);
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setEditingDueDateId(null);
                                  }
                                }}
                                className="text-[11px] font-medium bg-white border border-blue-400 rounded-lg px-1.5 py-1 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/30 max-w-[165px]"
                              />
                              <button
                                type="button"
                                disabled={dueDateSaving}
                                onClick={() => void commitDueDate(t, dueDateDraft || null)}
                                aria-label="Zapisz termin"
                                title="Zapisz termin"
                                className="px-1.5 py-1 rounded-md bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px]"
                              >
                                ✓
                              </button>
                              {effectiveDueDate && (
                                <button
                                  type="button"
                                  disabled={dueDateSaving}
                                  onClick={() => void commitDueDate(t, null)}
                                  aria-label="Wyczyść termin"
                                  title="Wyczyść termin"
                                  className="px-1.5 py-1 rounded-md bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold text-[10px]"
                                >
                                  ✕
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditingDueDateId(null)}
                                aria-label="Anuluj edycję terminu"
                                title="Anuluj"
                                className="px-1 py-1 rounded-md text-slate-400 hover:text-slate-700 text-[11px]"
                              >
                                ×
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={dueDateSaving}
                              onClick={() => {
                                setEditingDueDateId(t.id);
                                setDueDateDraft(toDateTimeLocalValue(effectiveDueDate));
                              }}
                              aria-label={`Edytuj termin zadania ${t.key || t.id}`}
                              title={dl ? `Termin: ${dl.formattedDate} (kliknij, aby zmienić)` : 'Kliknij, aby ustawić termin'}
                              className={`inline-flex items-center gap-1 rounded-lg transition-colors disabled:opacity-60 disabled:cursor-wait ${
                                dl
                                  ? `badge border cursor-pointer hover:brightness-95 ${
                                      dl.isOverdue
                                        ? 'bg-rose-100 text-rose-800 border-rose-300 font-bold'
                                        : dl.isUrgent
                                          ? 'bg-amber-100 text-amber-800 border-amber-200'
                                          : 'bg-slate-100 text-slate-700 border-slate-200'
                                    }`
                                  : 'px-2 py-1 text-[11px] font-semibold text-slate-400 hover:text-slate-700 hover:bg-slate-100 border border-dashed border-slate-200'
                              }`}
                            >
                              {dl ? `📅 ${dl.label}` : '+ Termin'}
                            </button>
                          )
                        ) : dl ? (
                          <span className={`badge ${dl.isOverdue ? 'bg-rose-100 text-rose-800 border-rose-300 font-bold' : dl.isUrgent ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>
                            📅 {dl.label}
                          </span>
                        ) : (
                          <span className="text-slate-300">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {t.assignees && t.assignees.length > 0 ? (
                            t.assignees.map(a => (
                              <span key={a.id} className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded-md border border-slate-200/80">
                                <UserAvatar name={a.name} avatarUrl={a.avatar_url} size="xs" />
                                <span>{formatMemberName(a.name)}</span>
                                {canWrite && (
                                  <button
                                    type="button"
                                    disabled={assigneeSaving}
                                    onClick={() => void handleInlineUnassign(t, a.id)}
                                    aria-label={`Usuń przypisanie ${formatMemberName(a.name)} z zadania ${t.key || t.id}`}
                                    title="Usuń przypisanie"
                                    className="text-slate-400 hover:text-rose-600 ml-0.5 leading-none disabled:opacity-50"
                                  >
                                    ×
                                  </button>
                                )}
                              </span>
                            ))
                          ) : t.assignee ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded-md border border-slate-200/80">
                              <UserAvatar name={t.assignee} size="xs" />
                              <span>{formatMemberName(t.assignee)}</span>
                            </span>
                          ) : !canWrite ? (
                            <span className="text-slate-300">—</span>
                          ) : null}

                          {canWrite && (
                            assigningTaskId === t.id ? (
                              <select
                                autoFocus
                                defaultValue=""
                                disabled={assigneeSaving}
                                aria-label={`Przypisz osobę do zadania ${t.key || t.id}`}
                                onChange={e => {
                                  if (e.target.value) {
                                    void handleInlineAssign(t, e.target.value);
                                  }
                                }}
                                onBlur={() => setAssigningTaskId(null)}
                                onKeyDown={e => {
                                  if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setAssigningTaskId(null);
                                  }
                                }}
                                className="text-[11px] font-semibold bg-white border border-blue-400 rounded-lg px-1.5 py-0.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 max-w-[150px]"
                              >
                                <option value="">Przypisz osobę...</option>
                                {canSelfAssign && currentUser && (
                                  <option value={currentUser.name}>
                                    ⭐ {currentUserName} (Ja)
                                  </option>
                                )}
                                {availableToAssign.map(m => (
                                  <option key={m.id} value={m.name}>
                                    {m.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <button
                                type="button"
                                disabled={assigneeSaving}
                                onClick={() => setAssigningTaskId(t.id)}
                                aria-label={`Przypisz osobę do zadania ${t.key || t.id}`}
                                title="Przypisz osobę"
                                className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md text-[11px] font-bold text-slate-400 hover:text-blue-700 hover:bg-blue-50 border border-dashed border-slate-300 hover:border-blue-300 transition-colors disabled:opacity-50 disabled:cursor-wait"
                              >
                                +
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {canWrite && (
          <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-2.5">
            {showQuickAdd ? (
              <form onSubmit={handleQuickCreate} className="flex items-center gap-2 flex-wrap">
                <input
                  type="text"
                  value={quickTitle}
                  onChange={e => setQuickTitle(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setShowQuickAdd(false);
                    }
                  }}
                  placeholder="Tytuł nowego zadania..."
                  autoFocus
                  disabled={creatingTask}
                  aria-label="Tytuł nowego zadania"
                  className="flex-1 min-w-[220px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                />
                <select
                  value={quickProject}
                  onChange={e => setQuickProject(e.target.value)}
                  disabled={creatingTask}
                  aria-label="Projekt nowego zadania"
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                >
                  <option value="">— Backlog —</option>
                  {activeProjects.map(p => (
                    <option key={p.slug} value={p.slug}>
                      {p.prefix} · {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={quickPriority}
                  onChange={e => setQuickPriority(e.target.value as TaskPriority)}
                  disabled={creatingTask}
                  aria-label="Priorytet nowego zadania"
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${PRIORITY_META[quickPriority].badge}`}
                >
                  {PRIORITY_ORDER.map(priority => (
                    <option key={priority} value={priority} className="bg-white text-slate-800">
                      {PRIORITY_META[priority].label}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min="0"
                  step="15"
                  value={quickEstimate}
                  onChange={e => setQuickEstimate(e.target.value)}
                  disabled={creatingTask}
                  placeholder="min"
                  aria-label="Estymacja w minutach"
                  className="w-20 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                />
                <button
                  type="submit"
                  disabled={creatingTask || !quickTitle.trim()}
                  className="btn-primary !py-1.5 !px-3 !text-xs"
                >
                  {creatingTask ? 'Dodawanie...' : 'Dodaj'}
                </button>
                <button
                  type="button"
                  disabled={creatingTask}
                  onClick={() => setShowQuickAdd(false)}
                  className="btn-ghost !py-1.5 !px-2.5 !text-xs"
                >
                  Anuluj
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={openQuickAdd}
                className="w-full text-left flex items-center gap-2 px-2 py-1 rounded-xl text-xs font-bold text-slate-500 hover:text-blue-700 hover:bg-blue-50/70 transition-colors cursor-pointer"
              >
                <span className="text-sm leading-none">＋</span>
                <span>Dodaj zadanie</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
