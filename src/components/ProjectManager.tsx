import { useState } from 'react';
import { Project, ProjectStatus, getColorClasses } from '../types';

interface Props {
  projects: Project[];
  onCreate: (data: Parameters<typeof import('../api').api.createProject>[0]) => Promise<unknown>;
  onUpdate: (slug: string, data: Parameters<typeof import('../api').api.updateProject>[1]) => Promise<unknown>;
  onDelete: (slug: string) => Promise<unknown>;
  onShare?: (project: Project) => void;
  onClose: () => void;
}

const COLORS = [
  { value: 'blue',    label: 'Niebieski', cls: 'bg-blue-500' },
  { value: 'emerald', label: 'Zielony',   cls: 'bg-emerald-500' },
  { value: 'amber',   label: 'Bursztyn',  cls: 'bg-amber-500' },
  { value: 'violet',  label: 'Fiolet',    cls: 'bg-violet-500' },
  { value: 'rose',    label: 'Różowy',    cls: 'bg-rose-500' },
  { value: 'cyan',    label: 'Cyjan',     cls: 'bg-cyan-500' },
  { value: 'slate',   label: 'Szary',     cls: 'bg-slate-500' },
];

const STATUSES: { value: ProjectStatus; label: string }[] = [
  { value: 'planning', label: 'Planowanie' },
  { value: 'active',   label: 'Aktywny' },
  { value: 'archived', label: 'Zarchiwizowany' },
];

export function ProjectManager({ projects, onCreate, onUpdate, onDelete, onShare, onClose }: Props) {
  const [editing, setEditing] = useState<Project | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Project> & { slug?: string }>({});
  const [confirmTarget, setConfirmTarget] = useState<Project | null>(null);

  function startCreate() {
    setForm({
      slug: '', name: '', prefix: '', color: 'blue', description: '',
      status: 'active', logo_url: '', repository_url: '', website: '',
      contact_email: '', matrix_room_id: '', sort_order: 0, is_active: true, parent_slug: null,
    });
    setIsNew(true);
    setEditing(null);
    setError(null);
  }

  function startEdit(p: Project) {
    setForm({ ...p });
    setIsNew(false);
    setEditing(p);
    setError(null);
  }

  function closeForm() {
    setEditing(null);
    setIsNew(false);
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (isNew) {
        if (!form.slug || !form.name) {
          setError('slug i name są wymagane');
          return;
        }
        await onCreate({
          slug: form.slug.trim(),
          name: form.name.trim(),
          prefix: (form.prefix || form.slug.substring(0, 3)).toUpperCase().substring(0, 3),
          description: form.description || undefined,
          color: form.color || 'blue',
          is_active: form.is_active !== false,
          status: form.status || 'active',
          logo_url: form.logo_url || undefined,
          repository_url: form.repository_url || undefined,
          website: form.website || undefined,
          contact_email: form.contact_email || undefined,
          matrix_room_id: form.matrix_room_id || undefined,
          sort_order: form.sort_order || 0,
          sprint_deadline: form.sprint_deadline || undefined,
        });
        closeForm();
      } else if (editing) {
        await onUpdate(editing.slug, {
          name: form.name?.trim(),
          prefix: form.prefix?.toUpperCase().substring(0, 3),
          description: form.description || '',
          color: form.color,
          is_active: form.is_active !== false,
          status: form.status,
          logo_url: form.logo_url || '',
          repository_url: form.repository_url || '',
          website: form.website || '',
          contact_email: form.contact_email || '',
          matrix_room_id: form.matrix_room_id || '',
          sort_order: form.sort_order,
          parent_slug: form.parent_slug || null,
          sprint_deadline: form.sprint_deadline || null,
        });
        closeForm();
      }
    } catch (e: any) {
      setError(e.message || 'Błąd zapisu');
    } finally {
      setSubmitting(false);
    }
  }

  const [filter, setFilter] = useState<'all' | 'active' | 'archived'>('active');

  function remove(p: Project) {
    setConfirmTarget(p);
  }

  async function confirmArchive() {
    if (!confirmTarget) return;
    setSubmitting(true);
    setConfirmTarget(null);
    try {
      await onDelete(confirmTarget.slug);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function restore(p: Project) {
    setSubmitting(true);
    try {
      await onUpdate(p.slug, { status: 'active', is_active: true });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  const activeProjects = projects.filter(p => p.is_active && p.status !== 'archived');
  const archivedProjects = projects.filter(p => !p.is_active || p.status === 'archived');
  const displayedProjects = filter === 'active' ? activeProjects : filter === 'archived' ? archivedProjects : projects;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div className="card w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-black">Zarządzanie projektami</h2>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-bold">
              <button
                onClick={() => setFilter('active')}
                className={`px-2.5 py-1 rounded transition-all ${filter === 'active' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
              >
                Aktywne ({activeProjects.length})
              </button>
              <button
                onClick={() => setFilter('archived')}
                className={`px-2.5 py-1 rounded transition-all ${filter === 'archived' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
              >
                Archiwum ({archivedProjects.length})
              </button>
              <button
                onClick={() => setFilter('all')}
                className={`px-2.5 py-1 rounded transition-all ${filter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
              >
                Wszystkie ({projects.length})
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {!isNew && !editing && (
              <button onClick={startCreate} className="btn-primary">+ Nowy projekt</button>
            )}
            <button onClick={onClose} className="text-slate-400 hover:text-slate-900 text-2xl leading-none">×</button>
          </div>
        </div>

        {(isNew || editing) ? (
          <form onSubmit={submit} className="p-6 space-y-4 overflow-y-auto flex-1">
            {error && <div className="p-3 bg-rose-50 text-rose-700 rounded-lg text-sm">{error}</div>}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Slug (id, np. "hubsys")</label>
                <input
                  type="text"
                  value={form.slug || ''}
                  onChange={e => setForm(f => ({ ...f, slug: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '') }))}
                  disabled={!isNew}
                  className="input font-mono"
                  required
                  placeholder="np. nexacard"
                />
              </div>
              <div>
                <label className="label">Nazwa</label>
                <input type="text" value={form.name || ''} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className="input" required placeholder="np. Nexacard" />
              </div>
              <div>
                <label className="label">Prefix ID (auto z sluga)</label>
                <input type="text" value={(form.prefix || '').toUpperCase().substring(0, 3)} onChange={e => setForm(f => ({ ...f, prefix: e.target.value.toUpperCase().substring(0, 3) }))} className="input font-mono" maxLength={3} />
              </div>
              <div>
                <label className="label">Status</label>
                <select value={form.status || 'active'} onChange={e => setForm(f => ({ ...f, status: e.target.value as ProjectStatus }))} className="input">
                  {STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="label">Opis</label>
                <textarea value={form.description || ''} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} className="input" rows={2} />
              </div>
              <div className="col-span-2">
                <label className="label">Kolor</label>
                <div className="flex gap-2 flex-wrap">
                  {COLORS.map(c => (
                    <button type="button" key={c.value} onClick={() => setForm(f => ({ ...f, color: c.value }))}
                      className={`w-10 h-10 rounded-lg ${c.cls} ring-2 ring-offset-2 ${form.color === c.value ? 'ring-slate-900' : 'ring-transparent'}`}
                      title={c.label}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="label">Logo URL (opcjonalne)</label>
                <input type="url" value={form.logo_url || ''} onChange={e => setForm(f => ({ ...f, logo_url: e.target.value }))} className="input" placeholder="https://..." />
              </div>
              <div>
                <label className="label">Repozytorium (Git.Hubsys.pl/GitHub)</label>
                <input type="url" value={form.repository_url || ''} onChange={e => setForm(f => ({ ...f, repository_url: e.target.value }))} className="input" />
              </div>
              <div>
                <label className="label">Strona WWW</label>
                <input type="url" value={form.website || ''} onChange={e => setForm(f => ({ ...f, website: e.target.value }))} className="input" />
              </div>
              <div>
                <label className="label">Email kontaktowy</label>
                <input type="email" value={form.contact_email || ''} onChange={e => setForm(f => ({ ...f, contact_email: e.target.value }))} className="input" />
              </div>
              <div className="col-span-2">
                <label className="label">Pokój Hubsys Flow (ID konwersacji / kanału powiadomień projektu)</label>
                <input
                  type="text"
                  value={form.matrix_room_id || ''}
                  onChange={e => setForm(f => ({ ...f, matrix_room_id: e.target.value }))}
                  placeholder="np. ID konwersacji grupowej Hubsys Flow lub @odbiorca"
                  className="input font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="label">Projekt nadrzędny (pod-projekt)</label>
                <select
                  value={form.parent_slug || ''}
                  onChange={e => setForm(f => ({ ...f, parent_slug: e.target.value || null }))}
                  className="input"
                >
                  <option value="">— Brak (projekt najwyższego poziomu) —</option>
                  {projects.filter(p => p.slug !== form.slug).map(p => (
                    <option key={p.slug} value={p.slug}>
                      {p.prefix} · {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="label">Deadline Sprintu / Projektu</label>
                <input 
                  type="datetime-local" 
                  value={form.sprint_deadline ? form.sprint_deadline.substring(0, 16) : ''} 
                  onChange={e => setForm(f => ({ ...f, sprint_deadline: e.target.value || null }))} 
                  className="input" 
                />
              </div>
              <div className="col-span-2 flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.is_active !== false} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} className="w-4 h-4" />
                  <span className="text-sm font-bold">Aktywny (czy wyświetlać)</span>
                </label>
                <label className="flex items-center gap-2 ml-6">
                  <span className="text-sm text-slate-600">Sort:</span>
                  <input type="number" value={form.sort_order || 0} onChange={e => setForm(f => ({ ...f, sort_order: parseInt(e.target.value || '0', 10) }))} className="input w-20" />
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
              <button type="button" onClick={closeForm} className="btn-secondary">Anuluj</button>
              <button type="submit" disabled={submitting} className="btn-primary">{submitting ? 'Zapisuję...' : (isNew ? 'Utwórz' : 'Zapisz')}</button>
            </div>
          </form>
        ) : (
          <div className="overflow-y-auto flex-1 p-6">
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-slate-500 sticky top-0 bg-white">
                <tr>
                  <th className="text-left py-2">Slug</th>
                  <th className="text-left py-2">Nazwa</th>
                  <th className="text-left py-2">Status</th>
                  <th className="text-right py-2">Zadania</th>
                  <th className="text-right py-2">Postęp</th>
                  <th className="text-right py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedProjects.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      Brak projektów w tej kategorii
                    </td>
                  </tr>
                ) : (
                  displayedProjects.map(p => {
                    const pct = p.task_count > 0 ? Math.round((p.done_count / p.task_count) * 100) : 0;
                    const isArchived = !p.is_active || p.status === 'archived';

                    return (
                      <tr key={p.slug} className={isArchived ? 'opacity-60 bg-slate-50/50' : ''}>
                        <td className="py-2.5 font-mono">{p.slug}</td>
                        <td className="py-2.5">
                          <div className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${getColorClasses(p.color).dot}`} />
                            <span className="font-bold">{p.name}</span>
                          </div>
                          {p.description && <div className="text-xs text-slate-500">{p.description}</div>}
                        </td>
                        <td className="py-2.5">
                          <span className={`badge ${
                            isArchived ? 'bg-slate-100 text-slate-600' :
                            p.status === 'active' ? 'bg-emerald-100 text-emerald-700' :
                            p.status === 'planning' ? 'bg-amber-100 text-amber-700' :
                            'bg-slate-100 text-slate-700'
                          }`}>
                            {isArchived ? 'Zarchiwizowany' : (p.status || 'active')}
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-medium">{p.task_count}</td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <div className="w-16 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                              <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-xs font-mono w-10">{pct}%</span>
                          </div>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {onShare && !isArchived && (
                            <button
                              onClick={() => onShare(p)}
                              className="text-indigo-600 hover:text-indigo-800 text-xs font-bold mr-3"
                              title="Udostępnij projekt klientowi"
                            >
                              🔗 Udostępnij
                            </button>
                          )}
                          <button onClick={() => startEdit(p)} className="text-blue-600 hover:text-blue-800 text-xs font-bold mr-3">Edytuj</button>
                          {isArchived ? (
                            <button
                              onClick={() => restore(p)}
                              disabled={submitting}
                              className="text-emerald-600 hover:text-emerald-800 text-xs font-bold"
                              title="Przywróć projekt z archiwum"
                            >
                              Przywróć
                            </button>
                          ) : (
                            <button
                              onClick={() => remove(p)}
                              disabled={submitting}
                              className="text-rose-600 hover:text-rose-800 text-xs font-bold"
                              title="Przenieś do archiwum"
                            >
                              Archiwizuj
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inline confirm dialog — zamiast confirm() blokowanego przez przeglądarkę */}
      {confirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-2xl p-6 max-w-sm w-full mx-4">
            <h3 className="text-base font-bold text-slate-900 mb-2">Archiwizować projekt?</h3>
            <p className="text-sm text-slate-600 mb-1">
              <span className="font-bold">{confirmTarget.name}</span> ({confirmTarget.slug})
            </p>
            <p className="text-sm text-slate-500 mb-5">
              Projekt i jego zadania zostaną ukryte w głównym widoku, ale zachowane w archiwum.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setConfirmTarget(null)}
                className="btn-secondary"
              >
                Anuluj
              </button>
              <button
                onClick={confirmArchive}
                disabled={submitting}
                className="btn-primary bg-rose-600 hover:bg-rose-700"
              >
                Archiwizuj
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
