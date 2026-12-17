import { useState, useEffect, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Task, TaskNote, TaskStatus, TaskPriority, TeamMember, Project, STATUS_META, STATUS_ORDER, PRIORITY_META, TaskLink, LINK_TYPE_META, AuthUser } from '../types';
import { api } from '../api';
import { renderInlineMd } from './TaskCard';
import { formatMemberName, parseDeadline } from '../utils';

interface Props {
  task: Task | null;
  isNew: boolean;
  onClose: () => void;
  onSave: (data: Partial<Task>) => Promise<Task>;
  onDelete: (id: string) => Promise<void>;
  onAssign: (id: string, member: string) => Promise<Task>;
  onUnassign: (id: string, memberId: number) => Promise<Task>;
  onCreateSubtask: (parentId: string, data: { title: string; priority?: string }) => Promise<Task>;
  onLinkTask: (src: string, target_id: string, type: 'blocks' | 'blocked_by' | 'relates_to' | 'duplicates') => Promise<void>;
  onUnlinkTask: (src: string, target: string, type?: string) => Promise<void>;
  onLogTime: (id: string, minutes: number, note?: string) => Promise<unknown>;
  onGetTime: (id: string) => Promise<{ entries: Array<{ id: number; minutes: number; note: string | null; agent_name: string; started_at: string }>; summary: { total: number; n: number } }>;
  members: TeamMember[];
  projects: Project[];
  defaultProject?: string;
  currentUser?: AuthUser | null;
}

export function TaskModal({ task, isNew, defaultProject, onClose, onSave, onDelete, onAssign, onUnassign, onCreateSubtask, onLinkTask, onUnlinkTask, onLogTime, onGetTime, members, projects, currentUser }: Props) {
  const [form, setForm] = useState<Partial<Task>>({});
  const [notes, setNotes] = useState<TaskNote[]>([]);
  const [newNote, setNewNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadingNotes, setLoadingNotes] = useState(false);
  // INF-9/10/11 state
  const [subtasks, setSubtasks] = useState<Task[]>([]);
  const [linksOut, setLinksOut] = useState<TaskLink[]>([]);
  const [linksIn, setLinksIn] = useState<TaskLink[]>([]);
  const [timeEntries, setTimeEntries] = useState<Array<{ id: number; minutes: number; note: string | null; agent_name: string; started_at: string }>>([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [newLinkTarget, setNewLinkTarget] = useState('');
  const [newLinkType, setNewLinkType] = useState<'blocks' | 'blocked_by' | 'relates_to' | 'duplicates'>('relates_to');
  const [newTimeMin, setNewTimeMin] = useState('');
  const [newTimeNote, setNewTimeNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [attachments, setAttachments] = useState<Array<{ id: number; filename: string; mime_type: string; size_bytes: number; uploaded_by: string; created_at: string }>>([]);
  const [uploading, setUploading] = useState(false);
  const [descTab, setDescTab] = useState<'write' | 'preview'>('write');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  // Czy user może edytować? (PM z team_members lub przypisany user)
  const canEdit = useMemo(() => {
    if (isNew) return true;
    if (!task) return true;
    // TODO: lepsza integracja z user state, na razie uproszczone
    return true;
  }, [isNew, task]);

  async function refreshAll(id: string) {
    const [full, timeRes, attRes] = await Promise.all([
      api.getTask(id).catch(() => null),
      onGetTime(id).catch(() => null),
      api.attachments(id).catch(() => []),
    ]);
    if (full) {
      setSubtasks(full.subtasks || []);
      setLinksOut(full.links_out || []);
      setLinksIn(full.links_in || []);
    }
    if (timeRes) setTimeEntries(timeRes.entries || []);
    setAttachments(attRes || []);
  }

  useEffect(() => {
    if (task) {
      setForm(task);
      if (!isNew && task.id) {
        setLoadingNotes(true);
        api.getTask(task.id)
          .then(full => {
            setNotes(full.notes || []);
            setSubtasks(full.subtasks || []);
            setLinksOut(full.links_out || []);
            setLinksIn(full.links_in || []);
            if (full.assignees) {
              setForm(prev => ({ ...prev, assignees: full.assignees, assignee: (full as any).assignee ?? prev.assignee }));
            }
          })
          .catch(() => setNotes([]))
          .finally(() => setLoadingNotes(false));
        onGetTime(task.id).then(r => setTimeEntries(r.entries || [])).catch(() => setTimeEntries([]));
        api.attachments(task.id).then(r => setAttachments(r || [])).catch(() => setAttachments([]));
      } else {
        setNotes([]); setSubtasks([]); setLinksOut([]); setLinksIn([]); setTimeEntries([]); setAttachments([]);
      }
    } else {
      // Default project: from prop defaultProject (if set and active), else first active project, fallback to hubsys
      const propProj = defaultProject && projects.find(p => p.slug.toLowerCase() === defaultProject.toLowerCase() && p.is_active);
      const defaultProj = propProj ? propProj.slug : (projects.find(p => p.is_active)?.slug || 'hubsys');
      setForm({ project: defaultProj, status: 'TODO', priority: 'MEDIUM' });
      setNotes([]); setSubtasks([]); setLinksOut([]); setLinksIn([]); setTimeEntries([]); setAttachments([]);
    }
  }, [task, isNew, projects, defaultProject]);

  if (!task && !isNew) return null;

  const set = (k: keyof Task, v: any) => setForm(prev => ({ ...prev, [k]: v }));

  async function handleSave() {
    setSaving(true);
    try {
      const saved = await onSave(form);
      if (isNew && pendingFiles.length > 0 && saved?.id) {
        await Promise.all(pendingFiles.map(f => api.uploadAttachment(saved.id, f).catch(e => console.error(e))));
      }
      onClose();
    } catch (err: any) {
      alert('Błąd zapisu: ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!task?.id) return;
    if (!confirm(`Usunąć zadanie ${task.id}?`)) return;
    setSaving(true);
    try {
      await onDelete(task.id);
      onClose();
    } catch (err: any) {
      alert('Błąd usuwania: ' + err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddNote() {
    if (!task?.id || !newNote.trim()) return;
    try {
      const created = await api.addNote(task.id, newNote.trim());
      setNotes(prev => [created, ...prev]);
      setNewNote('');
    } catch (err: any) {
      alert('Błąd dodawania notatki: ' + err.message);
    }
  }

  async function handleDeleteNote(noteId: number) {
    if (!task?.id) return;
    try {
      await api.deleteNote(task.id, noteId);
      setNotes(prev => prev.filter(n => n.id !== noteId));
    } catch (err: any) {
      alert('Błąd usuwania notatki: ' + err.message);
    }
  }

  async function handleUploadAttachment(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !task?.id) return;
    setUploading(true);
    try {
      await api.uploadAttachment(task.id, file);
      const att = await api.attachments(task.id).catch(() => []);
      setAttachments(att || []);
    } catch (err: any) {
      alert('Błąd uploadu: ' + err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleDeleteAttachment(id: number) {
    if (!confirm('Usunąć załącznik?')) return;
    try {
      await api.deleteAttachment(id);
      setAttachments(prev => prev.filter(a => a.id !== id));
    } catch (err: any) {
      alert('Błąd usuwania: ' + err.message);
    }
  }

  function formatSize(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  async function handleAddSubtask() {
    if (!task?.id || !newSubtaskTitle.trim()) return;
    try {
      const created = await onCreateSubtask(task.id, { title: newSubtaskTitle.trim() });
      setSubtasks(prev => [...prev, created]);
      setNewSubtaskTitle('');
    } catch (err: any) {
      alert('Błąd dodawania subtaska: ' + err.message);
    }
  }

  async function handleAddLink() {
    if (!task?.id || !newLinkTarget.trim()) return;
    try {
      await onLinkTask(task.id, newLinkTarget.trim(), newLinkType);
      setNewLinkTarget('');
      await refreshAll(task.id);
    } catch (err: any) {
      alert('Błąd linku: ' + err.message);
    }
  }

  async function handleRemoveLink(targetId: string, type: string, dir: 'out' | 'in') {
    if (!task?.id) return;
    try {
      await onUnlinkTask(task.id, targetId, type);
      await refreshAll(task.id);
    } catch (err: any) {
      alert('Błąd usuwania linku: ' + err.message);
    }
  }

  async function handleLogTime() {
    if (!task?.id || !newTimeMin) return;
    const min = Number(newTimeMin);
    if (min <= 0) return;
    try {
      await onLogTime(task.id, min, newTimeNote.trim() || undefined);
      setNewTimeMin(''); setNewTimeNote('');
      const r = await onGetTime(task.id);
      setTimeEntries(r.entries || []);
    } catch (err: any) {
      alert('Błąd logowania czasu: ' + err.message);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div className="card w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
          <div className="flex items-center gap-3">
            {task?.id && <span className="badge bg-slate-100 text-slate-700 font-mono">{task.id}</span>}
            <h2 className="text-lg font-black">{isNew ? 'Nowe zadanie' : 'Edycja zadania'}</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-900 text-2xl leading-none">×</button>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label className="label block mb-1">Tytuł *</label>
            <input className="input" value={form.title || ''} onChange={e => set('title', e.target.value)} autoFocus />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label block mb-1">Projekt</label>
              <select
                className="input"
                value={form.project || ''}
                onChange={e => set('project', e.target.value)}
              >
                <option value="">— Brak (backlog/inbox) —</option>
                {projects.filter(p => p.is_active).map(p => (
                  <option key={p.slug} value={p.slug}>
                    {p.prefix} · {p.name}
                  </option>
                ))}
              </select>
              {projects.length === 0 && (
                <p className="text-xs text-slate-500 mt-1">Ładowanie projektów…</p>
              )}
            </div>
            <div>
              <label className="label block mb-1">Priorytet</label>
              <select className="input" value={form.priority || 'MEDIUM'} onChange={e => set('priority', e.target.value as TaskPriority)}>
                {Object.entries(PRIORITY_META).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label block mb-1">Status</label>
              <select className="input" value={form.status || 'TODO'} onChange={e => set('status', e.target.value as TaskStatus)}>
                {STATUS_ORDER.map(s => (
                  <option key={s} value={s}>{STATUS_META[s].label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label block mb-1">Branch</label>
              <input className="input" value={form.branch || ''} onChange={e => set('branch', e.target.value)} placeholder="np. feat/abc" />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="label">Opis (Markdown)</label>
              <div className="flex gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => setDescTab('write')}
                  className={`px-2.5 py-0.5 rounded font-medium transition-colors ${descTab === 'write' ? 'bg-blue-100 text-blue-700 font-bold' : 'text-slate-500 hover:bg-slate-100'}`}
                >
                  Edytuj
                </button>
                <button
                  type="button"
                  onClick={() => setDescTab('preview')}
                  className={`px-2.5 py-0.5 rounded font-medium transition-colors ${descTab === 'preview' ? 'bg-blue-100 text-blue-700 font-bold' : 'text-slate-500 hover:bg-slate-100'}`}
                >
                  Podgląd
                </button>
              </div>
            </div>
            {descTab === 'preview' ? (
              <div
                className="p-3 bg-slate-50 rounded-lg border border-slate-200 min-h-[90px] text-sm text-slate-700 [&_h1]:text-lg [&_h1]:font-black [&_h1]:mb-2 [&_h2]:text-base [&_h2]:font-black [&_h2]:mb-1 [&_h3]:font-bold [&_h3]:mb-1 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-2 [&_li]:mb-0.5 [&_code]:bg-slate-200 [&_code]:px-1 [&_code]:rounded [&_code]:text-xs [&_pre]:bg-slate-900 [&_pre]:text-slate-100 [&_pre]:p-2 [&_pre]:rounded [&_pre]:overflow-x-auto [&_pre]:text-xs [&_pre]:mb-2 [&_a]:text-blue-600 [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_blockquote]:italic [&_table]:border-collapse [&_th]:border [&_th]:border-slate-300 [&_th]:px-2 [&_th]:py-1 [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1 cursor-pointer"
                onClick={() => setDescTab('write')}
                title="Kliknij, aby edytować"
              >
                {(form.description || '').trim() ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{form.description || ''}</ReactMarkdown>
                ) : (
                  <span className="text-slate-400 italic">Brak opisu (kliknij, aby napisać)</span>
                )}
              </div>
            ) : (
              <textarea
                className="input min-h-[90px] font-mono text-xs"
                value={form.description || ''}
                onChange={e => set('description', e.target.value)}
                placeholder="Opis w Markdown: **pogrubienie**, *kursywa*, - lista, ```kod```, [link](url)..."
              />
            )}
          </div>

          <div>
            <label className="label block mb-1">Tagi (comma-separated)</label>
            <input className="input" value={form.tags || ''} onChange={e => set('tags', e.target.value)} placeholder="np. security,wdo" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label block mb-1">Estimate (minuty)</label>
              <input className="input" type="number" min="0" value={form.estimate_min ?? ''} onChange={e => set('estimate_min', e.target.value ? Number(e.target.value) : null)} placeholder="np. 120" />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="label">Termin wykonania (Deadline)</label>
                {form.due_date && (() => {
                  const dl = parseDeadline(form.due_date);
                  if (!dl) return null;
                  return (
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${dl.isOverdue ? 'bg-rose-100 text-rose-800' : dl.isUrgent ? 'bg-amber-100 text-amber-800' : 'bg-blue-100 text-blue-800'}`}>
                      {dl.label}
                    </span>
                  );
                })()}
              </div>
              <input 
                className="input" 
                type="datetime-local" 
                value={form.due_date ? form.due_date.substring(0, 16) : ''} 
                onChange={e => set('due_date', e.target.value ? e.target.value : null)} 
              />
            </div>
          </div>

          {!isNew && task?.id && (
            <div>
              <label className="label block mb-2">Subtaski ({subtasks.filter(s => s.status === 'DONE').length}/{subtasks.length})</label>
              <div className="flex gap-2 mb-3">
                <input className="input" value={newSubtaskTitle} onChange={e => setNewSubtaskTitle(e.target.value)} placeholder="Tytuł subtaska..." onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddSubtask(); } }} />
                <button onClick={handleAddSubtask} disabled={!newSubtaskTitle.trim()} className="btn-ghost shrink-0">Dodaj</button>
              </div>
              {subtasks.length > 0 ? (
                <ul className="space-y-1.5">
                  {subtasks.map(s => (
                    <li key={s.id} className={`flex items-center justify-between gap-2 p-2 rounded-lg border ${s.status === 'DONE' ? 'bg-emerald-50 border-emerald-200 opacity-60' : 'bg-cyan-50 border-cyan-200'}`}>
                      <div className="flex items-center gap-2">
                        <span className={`badge ${s.status === 'DONE' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-700'} font-mono`}>{s.id}</span>
                        <span className="text-sm font-medium" dangerouslySetInnerHTML={{ __html: renderInlineMd(s.title) }} />
                      </div>
                      <span className="text-xs text-slate-500">{s.status}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-sm text-slate-400 italic">Brak subtasków</div>
              )}
            </div>
          )}

          {!isNew && task?.id && (
            <div>
              <label className="label block mb-2">Powiązania ({linksOut.length + linksIn.length})</label>
              <div className="flex gap-2 mb-3">
                <select className="input w-32" value={newLinkType} onChange={e => setNewLinkType(e.target.value as any)}>
                  {Object.entries(LINK_TYPE_META).map(([k, v]) => <option key={k} value={k}>{v.arrow} {v.label}</option>)}
                </select>
                <input className="input" value={newLinkTarget} onChange={e => setNewLinkTarget(e.target.value.toUpperCase())} placeholder="np. INF-10" />
                <button onClick={handleAddLink} disabled={!newLinkTarget.trim()} className="btn-ghost shrink-0">Link</button>
              </div>
              {[...linksOut.map(l => ({ ...l, dir: 'out' as const })), ...linksIn.map(l => ({ ...l, dir: 'in' as const }))].length > 0 ? (
                <ul className="space-y-1.5">
                  {linksOut.map(l => (
                    <li key={`out-${l.id}`} className="flex items-center justify-between gap-2 p-2 bg-rose-50 rounded-lg border border-rose-200">
                      <div className="flex items-center gap-2">
                        <span className={`badge ${LINK_TYPE_META[l.link_type].color}`}>{LINK_TYPE_META[l.link_type].arrow} {LINK_TYPE_META[l.link_type].label}</span>
                        <span className="font-mono text-sm">{l.id}</span>
                        <span className="text-sm text-slate-700" dangerouslySetInnerHTML={{ __html: renderInlineMd(l.title) }} />
                      </div>
                      <button onClick={() => handleRemoveLink(l.id, l.link_type, 'out')} className="text-slate-400 hover:text-rose-600 text-sm">×</button>
                    </li>
                  ))}
                  {linksIn.map(l => (
                    <li key={`in-${l.id}`} className="flex items-center justify-between gap-2 p-2 bg-amber-50 rounded-lg border border-amber-200">
                      <div className="flex items-center gap-2">
                        <span className={`badge ${LINK_TYPE_META[l.link_type].color}`}>{LINK_TYPE_META[l.link_type].arrow} {LINK_TYPE_META[l.link_type].label}</span>
                        <span className="font-mono text-sm">{l.id}</span>
                        <span className="text-sm text-slate-700" dangerouslySetInnerHTML={{ __html: renderInlineMd(l.title) }} />
                      </div>
                      <button onClick={() => handleRemoveLink(l.id, l.link_type, 'in')} className="text-slate-400 hover:text-rose-600 text-sm">×</button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-sm text-slate-400 italic">Brak powiązań</div>
              )}
            </div>
          )}

          {!isNew && task?.id && (
            <div>
              <label className="label block mb-2">Czas ({timeEntries.reduce((s, e) => s + e.minutes, 0)}min{form.estimate_min ? ` / ${form.estimate_min}min est.` : ''})</label>
              <div className="flex gap-2 mb-3">
                <input className="input w-24" type="number" min="1" value={newTimeMin} onChange={e => setNewTimeMin(e.target.value)} placeholder="min" />
                <input className="input" value={newTimeNote} onChange={e => setNewTimeNote(e.target.value)} placeholder="Co zrobiłeś..." onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleLogTime(); } }} />
                <button onClick={handleLogTime} disabled={!newTimeMin} className="btn-ghost shrink-0">Log</button>
              </div>
              {timeEntries.length > 0 ? (
                <ul className="space-y-1.5 max-h-40 overflow-y-auto">
                  {timeEntries.map(e => (
                    <li key={e.id} className="p-2 bg-emerald-50 rounded-lg border border-emerald-200">
                      <div className="flex items-center justify-between gap-2">
                        <span className="badge bg-emerald-100 text-emerald-700">{e.minutes}min</span>
                        <span className="text-xs text-slate-500">{e.agent_name}</span>
                        <span className="text-[10px] text-slate-400 font-mono">{e.started_at}</span>
                      </div>
                      {e.note && <p className="text-xs text-slate-600 mt-1">{e.note}</p>}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-sm text-slate-400 italic">Brak wpisów czasu</div>
              )}
            </div>
          )}

          {!isNew && task?.id && (() => {
            const currentUserName = currentUser ? formatMemberName(currentUser.name) : null;
            const currentAssignees = form.assignees || task.assignees || [];
            const isSelfAssigned = currentAssignees.some(a => formatMemberName(a.name) === currentUserName);

            // Pobierz unikalnych członków: najpierw z projektu, a jeśli mało to ze wszystkich projektów
            const availableMap = new Map<string, TeamMember>();
            members.forEach(m => {
              const clean = formatMemberName(m.name);
              if (!availableMap.has(clean) || m.project_slug === task.project) {
                availableMap.set(clean, m);
              }
            });
            const candidateList = Array.from(availableMap.values()).sort((a, b) => {
              if (a.project_slug === task.project && b.project_slug !== task.project) return -1;
              if (a.project_slug !== task.project && b.project_slug === task.project) return 1;
              return a.name.localeCompare(b.name);
            });

            return (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="label mb-0">Przydzieleni ({currentAssignees.length})</label>
                  {currentUser && !isSelfAssigned && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!task.id) return;
                        const myName = currentUser.name || currentUserName;
                        if (!myName) return;
                        try {
                          const updated = await onAssign(task.id, myName);
                          setForm(prev => ({ ...prev, ...updated }));
                        } catch (err: any) {
                          alert('Błąd przydziału samego siebie: ' + err.message);
                        }
                      }}
                      className="text-xs text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <span>🙋 Przypisz mnie do zadania</span>
                    </button>
                  )}
                </div>
                <div className="flex gap-2 mb-3">
                  <select id="assignee-select" className="input" defaultValue="">
                    <option value="" disabled>Wybierz członka zespołu...</option>
                    {currentUser && (
                      <option value={currentUser.name}>
                        ⭐ Przypisz do: {formatMemberName(currentUser.name)} (Ja)
                      </option>
                    )}
                    {candidateList.map(m => (
                      <option key={m.id} value={m.name}>
                        {formatMemberName(m.name)} {m.project_slug !== task.project ? `[${m.project_slug.toUpperCase()}]` : ''} {m.role !== 'member' ? `(${m.role})` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={async () => {
                      const sel = document.getElementById('assignee-select') as HTMLSelectElement | null;
                      const name = sel?.value;
                      if (!name || !task.id) return;
                      try {
                        const updated = await onAssign(task.id, name);
                        sel.value = '';
                        setForm(prev => ({ ...prev, ...updated }));
                      } catch (err: any) {
                        alert('Błąd przydziału: ' + err.message);
                      }
                    }}
                    className="btn-ghost shrink-0"
                  >Przydziel</button>
                </div>
                {currentAssignees.length > 0 ? (
                  <ul className="space-y-1.5">
                    {currentAssignees.map(a => (
                      <li key={a.id} className="flex items-center justify-between gap-2 p-2 bg-blue-50 rounded-lg border border-blue-200">
                        <span className="text-sm font-bold text-blue-800">👤 {formatMemberName(a.name)} {a.role !== 'member' && <span className="opacity-60 text-xs">({a.role})</span>}</span>
                        <button
                          onClick={async () => {
                            if (!task.id) return;
                            try {
                              const updated = await onUnassign(task.id, a.id);
                              setForm(prev => ({ ...prev, ...updated }));
                            } catch (err: any) {
                              alert('Błąd usuwania przydziału: ' + err.message);
                            }
                          }}
                          className="text-slate-400 hover:text-rose-600 text-sm"
                        >×</button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-sm text-slate-400 italic">Brak przydzielonych osób</div>
                )}
              </div>
            );
          })()}

          {!isNew && (
            <div>
              <label className="label block mb-2">Notatki ({notes.length})</label>
              <div className="flex gap-2 mb-3">
                <input
                  className="input"
                  value={newNote}
                  onChange={e => setNewNote(e.target.value)}
                  placeholder="Dodaj notatkę..."
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddNote(); } }}
                />
                <button onClick={handleAddNote} className="btn-ghost shrink-0">Dodaj</button>
              </div>
              {loadingNotes ? (
                <div className="text-sm text-slate-400 italic">Ładowanie...</div>
              ) : notes.length === 0 ? (
                <div className="text-sm text-slate-400 italic">Brak notatek</div>
              ) : (
                <ul className="space-y-2">
                  {notes.map(n => {
                    return (
                      <li key={n.id} className="flex items-start justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                        <div className="flex-1">
                          {editingNoteId === n.id && task ? (
                            <div className="flex gap-1">
                              <input
                                type="text"
                                defaultValue={n.note}
                                autoFocus
                                onKeyDown={async (e) => {
                                  if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                                    try {
                                      await api.editNote(task.id, n.id, e.currentTarget.value.trim());
                                      const full = await api.getTask(task.id).catch(() => null);
                                      if (full && full.notes) setNotes(full.notes);
                                      setEditingNoteId(null);
                                    } catch (err: any) { alert('Błąd: ' + err.message); }
                                  } else if (e.key === 'Escape') {
                                    setEditingNoteId(null);
                                  }
                                }}
                                onBlur={(e) => {
                                  if (e.currentTarget.value.trim() && e.currentTarget.value !== n.note && task) {
                                    api.editNote(task.id, n.id, e.currentTarget.value.trim())
                                      .then(async () => {
                                        const full = await api.getTask(task.id).catch(() => null);
                                        if (full && full.notes) setNotes(full.notes);
                                        setEditingNoteId(null);
                                      });
                                  } else {
                                    setEditingNoteId(null);
                                  }
                                }}
                                className="input flex-1 text-sm"
                              />
                            </div>
                          ) : (
                            <p
                              className="text-sm text-slate-700 whitespace-pre-wrap cursor-pointer hover:bg-slate-100 -m-1 p-1 rounded"
                              onClick={() => setEditingNoteId(n.id)}
                              title="Kliknij aby edytować"
                            >
                              {n.note}
                            </p>
                          )}
                          <p className="text-[10px] text-slate-400 mt-1 font-mono">{n.created_at}</p>
                        </div>
                        <button onClick={() => handleDeleteNote(n.id)} className="text-slate-400 hover:text-rose-600 text-sm">×</button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {isNew && (
          <div className="px-6 pb-6">
            <label className="label block mb-2">Załączniki ({pendingFiles.length})</label>
            <div className="flex gap-2 mb-3">
              <label className="btn-ghost cursor-pointer">
                📎 Dodaj pliki
                <input
                  type="file"
                  multiple
                  className="hidden"
                  onChange={e => {
                    if (e.target.files) {
                      const filesArray = Array.from(e.target.files);
                      setPendingFiles(prev => [...prev, ...filesArray]);
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            </div>
            {pendingFiles.length > 0 ? (
              <ul className="space-y-1.5">
                {pendingFiles.map((file, idx) => (
                  <li key={idx} className="flex items-center justify-between gap-2 p-2 bg-violet-50 rounded-lg border border-violet-200">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-violet-600 shrink-0">{file.type.startsWith('image/') ? '🖼' : '📎'}</span>
                      <span className="text-sm font-medium text-violet-800 truncate">{file.name}</span>
                      <span className="text-[10px] text-slate-400 shrink-0">{formatSize(file.size)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendingFiles(prev => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-rose-600 text-sm shrink-0"
                      title="Usuń"
                    >×</button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-sm text-slate-400 italic">Brak wybranych załączników</div>
            )}
          </div>
        )}

        {!isNew && task?.id && (
          <div className="px-6 pb-6">
            <label className="label block mb-2">Załączniki ({attachments.length})</label>
            <div className="flex gap-2 mb-3">
              <label className={`btn-ghost cursor-pointer ${uploading ? 'opacity-50 pointer-events-none' : ''}`}>
                📎 {uploading ? 'Wgrywanie...' : 'Dodaj plik'}
                <input type="file" className="hidden" onChange={handleUploadAttachment} />
              </label>
            </div>
            {attachments.length > 0 ? (
              <>
                {attachments.filter(a => a.mime_type.startsWith('image/')).length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-3">
                    {attachments.filter(a => a.mime_type.startsWith('image/')).map(a => (
                      <a
                        key={`img-${a.id}`}
                        href={api.attachmentDownloadUrl(a.id)}
                        target="_blank"
                        rel="noopener"
                        className="block relative group aspect-square bg-slate-100 rounded-lg overflow-hidden border border-slate-200 hover:border-violet-400"
                        title={a.filename}
                      >
                        <img
                          src={api.attachmentDownloadUrl(a.id)}
                          alt={a.filename}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <span className="text-[10px] text-white truncate block">{a.filename}</span>
                        </div>
                      </a>
                    ))}
                  </div>
                )}
                <ul className="space-y-1.5">
                  {attachments.map(a => (
                    <li key={a.id} className="flex items-center justify-between gap-2 p-2 bg-violet-50 rounded-lg border border-violet-200">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-violet-600 shrink-0">{a.mime_type.startsWith('image/') ? '🖼' : '📎'}</span>
                        <a href={api.attachmentDownloadUrl(a.id)} target="_blank" rel="noopener" className="text-sm font-medium text-violet-800 hover:underline truncate">{a.filename}</a>
                        <span className="text-[10px] text-slate-400 shrink-0">{formatSize(a.size_bytes)}</span>
                      </div>
                      <button onClick={() => handleDeleteAttachment(a.id)} className="text-slate-400 hover:text-rose-600 text-sm shrink-0" title="Usuń">×</button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <div className="text-sm text-slate-400 italic">Brak załączników</div>
            )}
          </div>
        )}

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-2 sticky bottom-0">
          {!isNew && task?.id ? (
            <button onClick={handleDelete} disabled={saving} className="btn-danger">Usuń</button>
          ) : <div />}
          <div className="flex gap-2">
            <button onClick={onClose} className="btn-ghost">Anuluj</button>
            <button onClick={handleSave} disabled={saving || !form.title} className="btn-primary">
              {saving ? 'Zapisywanie...' : 'Zapisz'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
