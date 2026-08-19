import { useState, useEffect } from 'react';
import { Task, TaskNote, TaskStatus, TaskPriority, TeamMember, STATUS_META, STATUS_ORDER, PRIORITY_META } from '../types';
import { api } from '../api';

interface Props {
  task: Task | null;
  isNew: boolean;
  onClose: () => void;
  onSave: (data: Partial<Task>) => Promise<Task>;
  onDelete: (id: string) => Promise<void>;
  onAssign: (id: string, member: string) => Promise<Task>;
  onUnassign: (id: string, memberId: number) => Promise<Task>;
  members: TeamMember[];
}

export function TaskModal({ task, isNew, onClose, onSave, onDelete, onAssign, onUnassign, members }: Props) {
  const [form, setForm] = useState<Partial<Task>>({});
  const [notes, setNotes] = useState<TaskNote[]>([]);
  const [newNote, setNewNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [loadingNotes, setLoadingNotes] = useState(false);

  useEffect(() => {
    if (task) {
      setForm(task);
      if (!isNew && task.id) {
        setLoadingNotes(true);
        api.getTask(task.id)
          .then(full => setNotes(full.notes || []))
          .catch(() => setNotes([]))
          .finally(() => setLoadingNotes(false));
      } else {
        setNotes([]);
      }
    } else {
      setForm({ project: 'HUBSYS', status: 'TODO', priority: 'MEDIUM' });
      setNotes([]);
    }
  }, [task, isNew]);

  if (!task && !isNew) return null;

  const set = (k: keyof Task, v: any) => setForm(prev => ({ ...prev, [k]: v }));

  async function handleSave() {
    setSaving(true);
    try {
      await onSave(form);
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
              <select className="input" value={form.project || 'HUBSYS'} onChange={e => set('project', e.target.value.toUpperCase())}>
                {['HUBSYS', 'NEXA', 'OFFERINO', 'PORTAL', 'STREAM', 'INFRA', 'FLOW'].map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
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
            <label className="label block mb-1">Opis</label>
            <textarea className="input min-h-[80px]" value={form.description || ''} onChange={e => set('description', e.target.value)} />
          </div>

          <div>
            <label className="label block mb-1">Tagi (comma-separated)</label>
            <input className="input" value={form.tags || ''} onChange={e => set('tags', e.target.value)} placeholder="np. security,wdo" />
          </div>

          {!isNew && task?.id && (
            <div>
              <label className="label block mb-2">Przydzieleni ({task.assignees?.length || 0})</label>
              <div className="flex gap-2 mb-3">
                <select id="assignee-select" className="input" defaultValue="">
                  <option value="" disabled>Wybierz członka zespołu...</option>
                  {members
                    .filter(m => m.project_slug === task.project || members.some(x => x.project_slug === task.project && x.id === m.id))
                    .map(m => (
                      <option key={m.id} value={m.name}>{m.name}{m.role !== 'member' ? ` (${m.role})` : ''}</option>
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
                      setForm(updated);
                      const full = await api.getTask(task.id).catch(() => null);
                      if (full) setForm(prev => ({ ...prev, assignees: full.assignees }));
                    } catch (err: any) {
                      alert('Błąd przydziału: ' + err.message);
                    }
                  }}
                  className="btn-ghost shrink-0"
                >Przydziel</button>
              </div>
              {task.assignees && task.assignees.length > 0 ? (
                <ul className="space-y-1.5">
                  {task.assignees.map(a => (
                    <li key={a.id} className="flex items-center justify-between gap-2 p-2 bg-blue-50 rounded-lg border border-blue-200">
                      <span className="text-sm font-bold text-blue-800">👤 {a.name} {a.role !== 'member' && <span className="opacity-60 text-xs">({a.role})</span>}</span>
                      <button
                        onClick={async () => {
                          if (!task.id) return;
                          try {
                            const updated = await onUnassign(task.id, a.id);
                            setForm(updated);
                            const full = await api.getTask(task.id).catch(() => null);
                            if (full) setForm(prev => ({ ...prev, assignees: full.assignees }));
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
          )}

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
                  {notes.map(n => (
                    <li key={n.id} className="flex items-start justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                      <div>
                        <p className="text-sm text-slate-700 whitespace-pre-wrap">{n.note}</p>
                        <p className="text-[10px] text-slate-400 mt-1 font-mono">{n.created_at}</p>
                      </div>
                      <button onClick={() => handleDeleteNote(n.id)} className="text-slate-400 hover:text-rose-600 text-sm">×</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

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
