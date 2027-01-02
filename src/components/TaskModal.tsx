import { useState, useEffect, useRef } from 'react';
import {
  Task,
  TaskNote,
  TaskStatus,
  TaskPriority,
  TeamMember,
  Project,
  Sprint,
  STATUS_META,
  STATUS_ORDER,
  PRIORITY_META,
  TaskLink,
  AuthUser,
} from '../types';
import { api } from '../api';
import { parseDeadline, toDateTimeLocalValue } from '../utils';
import { InlineConfirm } from './common/InlineConfirm';
import { TaskDescriptionField } from './task-modal/TaskDescriptionField';
import { TaskSubtasksSection } from './task-modal/TaskSubtasksSection';
import { TaskLinksSection } from './task-modal/TaskLinksSection';
import { TaskTimeSection, TimeEntryItem } from './task-modal/TaskTimeSection';
import { TaskAssigneesSection } from './task-modal/TaskAssigneesSection';
import { TaskNotesSection } from './task-modal/TaskNotesSection';
import { TaskAttachmentsSection, AttachmentItem } from './task-modal/TaskAttachmentsSection';

interface Props {
  task: Task | null;
  isNew: boolean;
  canEdit: boolean;
  escapeDisabled?: boolean;
  onClose: () => void;
  onSave: (data: Partial<Task>) => Promise<Task>;
  onDelete: (id: string) => Promise<void>;
  onAssign: (id: string, member: string) => Promise<Task>;
  onUnassign: (id: string, memberId: number | string) => Promise<Task>;
  onCreateSubtask: (parentId: string, data: { title: string; priority?: string }) => Promise<Task>;
  onLinkTask: (src: string, target_id: string, type: TaskLink['link_type']) => Promise<void>;
  onUnlinkTask: (src: string, target: string, type?: string) => Promise<void>;
  onLogTime: (id: string, minutes: number, note?: string) => Promise<unknown>;
  onGetTime: (id: string) => Promise<{ entries: TimeEntryItem[]; summary: { total: number; n: number } }>;
  members: TeamMember[];
  projects: Project[];
  sprints?: Sprint[];
  defaultProject?: string;
  currentUser?: AuthUser | null;
}

export function TaskModal({
  task,
  isNew,
  canEdit,
  escapeDisabled = false,
  defaultProject,
  onClose,
  onSave,
  onDelete,
  onAssign,
  onUnassign,
  onCreateSubtask,
  onLinkTask,
  onUnlinkTask,
  onLogTime,
  onGetTime,
  members,
  projects,
  sprints = [],
  currentUser,
}: Props) {
  const [form, setForm] = useState<Partial<Task>>({});
  const [notes, setNotes] = useState<TaskNote[]>([]);
  const [subtasks, setSubtasks] = useState<Task[]>([]);
  const [linksOut, setLinksOut] = useState<TaskLink[]>([]);
  const [linksIn, setLinksIn] = useState<TaskLink[]>([]);
  const [timeEntries, setTimeEntries] = useState<TimeEntryItem[]>([]);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [loadingNotes, setLoadingNotes] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reportError = (prefix: string, err: unknown) => {
    setError(`${prefix}: ${err instanceof Error ? err.message : 'Nieznany błąd'}`);
  };

  async function refreshDetails(id: string) {
    const [full, timeRes, attRes] = await Promise.all([
      api.getTask(id).catch(() => null),
      onGetTime(id).catch(() => null),
      api.attachments(id).catch(() => []),
    ]);
    if (full) {
      setNotes(full.notes || []);
      setSubtasks(full.subtasks || []);
      setLinksOut(full.links_out || []);
      setLinksIn(full.links_in || []);
      if (full.assignees) {
        setForm(prev => ({ ...prev, assignees: full.assignees, assignee: full.assignee ?? prev.assignee }));
      }
    }
    if (timeRes) setTimeEntries(timeRes.entries || []);
    setAttachments(attRes || []);
  }

  const taskRef = useRef(task);
  taskRef.current = task;
  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const defaultProjectRef = useRef(defaultProject);
  defaultProjectRef.current = defaultProject;

  const taskId = task?.id ?? null;

  useEffect(() => {
    setError(null);
    setConfirmDelete(false);
    setPendingFiles([]);
    const currentTask = taskRef.current;
    if (currentTask && !isNew) {
      setForm(currentTask);
      if (currentTask.id) {
        setLoadingNotes(true);
        refreshDetails(currentTask.id).finally(() => setLoadingNotes(false));
      } else {
        setNotes([]); setSubtasks([]); setLinksOut([]); setLinksIn([]); setTimeEntries([]); setAttachments([]);
      }
    } else if (isNew) {
      const currentProjects = projectsRef.current;
      const currentDefaultProject = defaultProjectRef.current;
      const propProj = currentDefaultProject && currentProjects.find(p => p.slug.toLowerCase() === currentDefaultProject.toLowerCase() && p.is_active);
      const defaultProj = propProj ? propProj.slug : (currentProjects.find(p => p.is_active)?.slug || '');
      setForm({ project: defaultProj, status: 'TODO', priority: 'MEDIUM' });
      setNotes([]); setSubtasks([]); setLinksOut([]); setLinksIn([]); setTimeEntries([]); setAttachments([]);
    }
  }, [taskId, isNew]);

  useEffect(() => {
    if ((!task && !isNew) || escapeDisabled) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented || saving) return;
      e.preventDefault();
      if (confirmDelete) {
        setConfirmDelete(false);
        return;
      }
      onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [task, isNew, escapeDisabled, saving, confirmDelete, onClose]);

  if (!task && !isNew) return null;

  const setField = <K extends keyof Task>(key: K, value: Task[K]) =>
    setForm(prev => ({ ...prev, [key]: value }));

  async function handleSave() {
    if (!canEdit) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await onSave(form);
      if (isNew && pendingFiles.length > 0 && saved?.id) {
        await Promise.all(pendingFiles.map(f => api.uploadAttachment(saved.id, f).catch(() => {})));
      }
      onClose();
    } catch (err: unknown) {
      reportError('Błąd zapisu', err);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!task?.id || !canEdit) return;
    setSaving(true);
    setError(null);
    try {
      await onDelete(task.id);
      onClose();
    } catch (err: unknown) {
      reportError('Błąd usuwania', err);
    } finally {
      setSaving(false);
    }
  }

  const dl = parseDeadline(form.due_date);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[2px]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isNew ? 'Nowe zadanie' : task?.key ? `Zadanie ${task.key}` : 'Edycja zadania'}
        className={`card w-full h-full max-h-screen overflow-y-auto rounded-none border-y-0 border-r-0 shadow-2xl transition-[max-width] duration-200 flex flex-col ${
          expanded ? 'max-w-none border-l-0' : 'max-w-[620px]'
        }`}
        onClick={e => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
          <div className={`flex items-center justify-between gap-3 ${expanded ? 'max-w-5xl mx-auto w-full' : ''}`}>
            <div className="flex items-center gap-3 min-w-0">
              {task?.id && <span className="badge bg-slate-100 text-slate-700 font-mono shrink-0">{task.key || task.id}</span>}
              <h2 className="text-lg font-black truncate">{isNew ? 'Nowe zadanie' : canEdit ? 'Edycja zadania' : 'Podgląd zadania'}</h2>
              {!canEdit && (
                <span className="badge bg-amber-100 text-amber-800 border border-amber-200 text-[10px] shrink-0">
                  Tylko odczyt
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setExpanded(prev => !prev)}
                aria-label={expanded ? 'Zwiń do panelu bocznego' : 'Rozwiń do pełnego widoku'}
                aria-pressed={expanded}
                title={expanded ? 'Zwiń do panelu bocznego' : 'Rozwiń do pełnego widoku'}
                className="hidden sm:inline-flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors"
              >
                {expanded ? (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 9L4 4m0 0v4m0-4h4m7 5l5-5m0 0v4m0-4h-4M9 15l-5 5m0 0v-4m0 4h4m7-5l5 5m0 0v-4m0 4h-4" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5v-4m0 4h-4m4 0l-5-5" />
                  </svg>
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Zamknij panel zadania"
                title="Zamknij (Esc)"
                className="text-slate-400 hover:text-slate-900 text-2xl leading-none px-1 shrink-0"
              >
                ×
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1">
          <div className={`p-6 space-y-4 ${expanded ? 'max-w-5xl mx-auto w-full' : ''}`}>
          <div>
            <label className="label block mb-1">Tytuł *</label>
            <input
              className="input"
              value={form.title || ''}
              onChange={e => setField('title', e.target.value)}
              disabled={!canEdit}
              autoFocus={canEdit}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label block mb-1">Projekt</label>
              <select
                className="input"
                value={form.project || ''}
                onChange={e => {
                  const nextProject = e.target.value;
                  setForm(prev => ({ ...prev, project: nextProject, sprint_id: null }));
                }}
                disabled={!canEdit}
              >
                <option value="">— Brak (backlog/inbox) —</option>
                {projects.filter(p => p.is_active).map(p => (
                  <option key={p.slug} value={p.slug}>{p.prefix} · {p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label block mb-1">Priorytet</label>
              <select className="input" value={form.priority || 'MEDIUM'} onChange={e => setField('priority', e.target.value as TaskPriority)} disabled={!canEdit}>
                {Object.entries(PRIORITY_META).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label block mb-1">Status</label>
              <select className="input" value={form.status || 'TODO'} onChange={e => setField('status', e.target.value as TaskStatus)} disabled={!canEdit}>
                {STATUS_ORDER.map(s => (
                  <option key={s} value={s}>{STATUS_META[s].label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label block mb-1">Sprint</label>
              <select
                className="input"
                value={form.sprint_id || ''}
                onChange={e => setField('sprint_id', e.target.value || null)}
                disabled={!canEdit}
              >
                <option value="">📥 Backlog (bez sprintu)</option>
                {sprints
                  .filter(s => (!s.project || !form.project || s.project === form.project) && (s.status !== 'completed' || s.id === form.sprint_id))
                  .map(s => (
                    <option key={s.id} value={s.id}>
                      {s.status === 'active' ? '▶ ' : s.status === 'completed' ? '✓ ' : '○ '}
                      {s.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="label block mb-1">Branch</label>
              <input className="input" value={form.branch || ''} onChange={e => setField('branch', e.target.value)} placeholder="np. feat/abc" disabled={!canEdit} />
            </div>
          </div>

          <TaskDescriptionField
            value={form.description || ''}
            canEdit={canEdit}
            onChange={v => setField('description', v)}
          />

          <div>
            <label className="label block mb-1">Tagi (oddzielone przecinkami)</label>
            <input className="input" value={form.tags || ''} onChange={e => setField('tags', e.target.value)} placeholder="np. security,wdo" disabled={!canEdit} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <div className="flex items-center justify-between min-h-[20px] mb-1">
                <label className="label">Estimate (minuty)</label>
              </div>
              <input
                className="input"
                type="number"
                min="0"
                value={form.estimate_min ?? ''}
                onChange={e => setField('estimate_min', e.target.value ? Number(e.target.value) : null)}
                placeholder="np. 120"
                disabled={!canEdit}
              />
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 min-h-[20px] mb-1">
                <label className="label">Termin wykonania (Deadline)</label>
                {dl && (
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 ${dl.isOverdue ? 'bg-rose-100 text-rose-800' : dl.isUrgent ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'}`}>
                    {dl.label}
                  </span>
                )}
              </div>
              <input
                className="input min-w-0"
                type="datetime-local"
                value={toDateTimeLocalValue(form.due_date)}
                onChange={e => setField('due_date', e.target.value || null)}
                disabled={!canEdit}
              />
            </div>
          </div>

          {!isNew && task?.id && (
            <>
              <TaskSubtasksSection
                subtasks={subtasks}
                canEdit={canEdit}
                onAdd={async (title) => {
                  try {
                    const created = await onCreateSubtask(task.id, { title });
                    setSubtasks(prev => [...prev, created]);
                  } catch (err) { reportError('Błąd dodawania subtaska', err); }
                }}
              />

              <TaskLinksSection
                linksOut={linksOut}
                linksIn={linksIn}
                canEdit={canEdit}
                onAdd={async (targetId, type) => {
                  try {
                    await onLinkTask(task.id, targetId, type);
                    await refreshDetails(task.id);
                  } catch (err) { reportError('Błąd linku', err); }
                }}
                onRemove={async (targetId, type) => {
                  try {
                    await onUnlinkTask(task.id, targetId, type);
                    await refreshDetails(task.id);
                  } catch (err) { reportError('Błąd usuwania linku', err); }
                }}
              />

              <TaskTimeSection
                entries={timeEntries}
                estimateMin={form.estimate_min}
                canEdit={canEdit}
                onLog={async (minutes, note) => {
                  try {
                    await onLogTime(task.id, minutes, note);
                    const r = await onGetTime(task.id);
                    setTimeEntries(r.entries || []);
                  } catch (err) { reportError('Błąd logowania czasu', err); }
                }}
              />

              <TaskAssigneesSection
                projectSlug={task.project}
                assignees={form.assignees || task.assignees || []}
                members={members}
                currentUser={currentUser}
                canEdit={canEdit}
                onAssign={async (memberName) => {
                  try {
                    const updated = await onAssign(task.id, memberName);
                    setForm(prev => ({ ...prev, assignees: updated.assignees, assignee: updated.assignee }));
                  } catch (err) { reportError('Błąd przydziału', err); }
                }}
                onUnassign={async (memberId) => {
                  try {
                    const updated = await onUnassign(task.id, memberId);
                    setForm(prev => ({ ...prev, assignees: updated.assignees, assignee: updated.assignee }));
                  } catch (err) { reportError('Błąd usuwania przydziału', err); }
                }}
              />

              <TaskNotesSection
                notes={notes}
                loading={loadingNotes}
                canEdit={canEdit}
                onAdd={async (text) => {
                  try {
                    const created = await api.addNote(task.id, text);
                    setNotes(prev => [created, ...prev]);
                  } catch (err) { reportError('Błąd dodawania notatki', err); }
                }}
                onEdit={async (noteId, text) => {
                  try {
                    await api.editNote(task.id, noteId, text);
                    await refreshDetails(task.id);
                  } catch (err) { reportError('Błąd edycji notatki', err); }
                }}
                onDelete={async (noteId) => {
                  try {
                    await api.deleteNote(task.id, noteId);
                    setNotes(prev => prev.filter(n => n.id !== noteId));
                  } catch (err) { reportError('Błąd usuwania notatki', err); }
                }}
              />
            </>
          )}
        </div>

          <div className={expanded ? 'max-w-5xl mx-auto w-full' : ''}>
            <TaskAttachmentsSection
              isNew={isNew}
              canEdit={canEdit}
              attachments={attachments}
              pendingFiles={pendingFiles}
              uploading={uploading}
              onAddPending={files => setPendingFiles(prev => [...prev, ...files])}
              onRemovePending={idx => setPendingFiles(prev => prev.filter((_, i) => i !== idx))}
              onUpload={async (file) => {
                if (!task?.id) return;
                setUploading(true);
                try {
                  await api.uploadAttachment(task.id, file);
                  const list = await api.attachments(task.id).catch(() => []);
                  setAttachments(list || []);
                } catch (err) {
                  reportError('Błąd uploadu', err);
                } finally {
                  setUploading(false);
                }
              }}
              onDelete={async (id) => {
                try {
                  await api.deleteAttachment(id);
                  setAttachments(prev => prev.filter(a => a.id !== id));
                } catch (err) {
                  reportError('Błąd usuwania załącznika', err);
                }
              }}
            />
          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 sticky bottom-0">
          <div className={`space-y-2 ${expanded ? 'max-w-5xl mx-auto w-full' : ''}`}>
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs font-semibold flex items-center justify-between gap-2" role="alert">
              <span>⚠ {error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Zamknij komunikat błędu"
                className="text-rose-400 hover:text-rose-700"
              >
                ×
              </button>
            </div>
          )}
          {confirmDelete && task?.id && canEdit ? (
            <InlineConfirm
              message={`Czy na pewno chcesz usunąć zadanie ${task.key || task.id}?`}
              confirmLabel="Usuń zadanie"
              busy={saving}
              onCancel={() => setConfirmDelete(false)}
              onConfirm={handleDelete}
            />
          ) : (
            <div className="flex items-center justify-between gap-2">
              {!isNew && task?.id && canEdit ? (
                <button type="button" onClick={() => { setError(null); setConfirmDelete(true); }} disabled={saving} className="btn-danger">
                  Usuń
                </button>
              ) : (
                <div />
              )}
              <div className="flex gap-2">
                <button type="button" onClick={onClose} className="btn-ghost">
                  {canEdit ? 'Anuluj' : 'Zamknij'}
                </button>
                {canEdit && (
                  <button type="button" onClick={handleSave} disabled={saving || !form.title} className="btn-primary">
                    {saving ? 'Zapisywanie...' : 'Zapisz'}
                  </button>
                )}
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}
