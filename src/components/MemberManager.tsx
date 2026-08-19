import { useState } from 'react';
import { TeamMember, MemberRole } from '../types';

interface Props {
  members: TeamMember[];
  projects: { slug: string; name: string }[];
  onCreate: (project_slug: string, name: string, role?: MemberRole) => Promise<unknown>;
  onUpdate: (id: number, data: { name?: string; role?: MemberRole }) => Promise<unknown>;
  onDelete: (id: number) => Promise<unknown>;
  onClose: () => void;
}

export function MemberManager({ members, projects, onCreate, onUpdate, onDelete, onClose }: Props) {
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [filterProject, setFilterProject] = useState<string>('');
  const [form, setForm] = useState<{ project_slug: string; name: string; role: MemberRole }>({
    project_slug: '', name: '', role: 'member',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = filterProject ? members.filter(m => m.project_slug === filterProject) : members;

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    if (!form.project_slug || !form.name.trim()) {
      setError('projekt i nazwa są wymagane');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate(form.project_slug, form.name.trim(), form.role);
      setForm({ project_slug: form.project_slug, name: '', role: 'member' });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    setSubmitting(true);
    setError(null);
    try {
      await onUpdate(editing.id, { name: editing.name, role: editing.role });
      setEditing(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function remove(m: TeamMember) {
    if (!confirm(`Usunąć członka "${m.name}" z projektu ${m.project_slug}?`)) return;
    setSubmitting(true);
    try {
      await onDelete(m.id);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  // Grupuj po projekcie
  const byProject: Record<string, TeamMember[]> = {};
  for (const m of filtered) {
    (byProject[m.project_slug] ??= []).push(m);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div className="card w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-lg font-black">Członkowie zespołów ({members.length})</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-900 text-2xl leading-none">×</button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {error && <div className="p-3 bg-rose-50 text-rose-700 rounded-lg text-sm">{error}</div>}

          {/* Dodaj nowego */}
          <form onSubmit={addMember} className="card p-4 bg-slate-50">
            <div className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-3">Dodaj członka</div>
            <div className="grid grid-cols-12 gap-2">
              <select
                value={form.project_slug}
                onChange={e => setForm(f => ({ ...f, project_slug: e.target.value }))}
                className="input col-span-4"
                required
              >
                <option value="">— projekt —</option>
                {projects.map(p => <option key={p.slug} value={p.slug}>{p.slug} ({p.name})</option>)}
              </select>
              <input
                type="text"
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                placeholder="np. janek"
                className="input col-span-5"
                required
              />
              <select
                value={form.role}
                onChange={e => setForm(f => ({ ...f, role: e.target.value as MemberRole }))}
                className="input col-span-2"
              >
                <option value="member">member</option>
                <option value="lead">lead</option>
              </select>
              <button type="submit" disabled={submitting} className="btn-primary col-span-1">+</button>
            </div>
          </form>

          {/* Filtr */}
          <div className="flex items-center gap-2">
            <label className="text-xs uppercase font-bold text-slate-500">Projekt:</label>
            <select value={filterProject} onChange={e => setFilterProject(e.target.value)} className="input max-w-xs">
              <option value="">Wszystkie ({members.length})</option>
              {projects.map(p => {
                const cnt = members.filter(m => m.project_slug === p.slug).length;
                return <option key={p.slug} value={p.slug}>{p.slug} ({cnt})</option>;
              })}
            </select>
          </div>

          {/* Tabela */}
          <div>
            {Object.keys(byProject).sort().map(projSlug => {
              const projName = projects.find(p => p.slug === projSlug)?.name || projSlug;
              const projMembers = byProject[projSlug];
              return (
                <div key={projSlug} className="mb-4">
                  <div className="text-xs uppercase tracking-wider font-bold text-slate-700 mb-1 px-1">
                    {projSlug} <span className="text-slate-400 font-normal">— {projName}</span>
                    <span className="ml-2 badge bg-slate-100 text-slate-600">{projMembers.length}</span>
                  </div>
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-slate-100">
                      {projMembers.map(m => (
                        <tr key={m.id}>
                          <td className="py-1.5 font-mono w-10">{m.id}</td>
                          <td className="py-1.5">
                            {editing?.id === m.id ? (
                              <input
                                value={editing.name}
                                onChange={e => setEditing({ ...editing, name: e.target.value })}
                                className="input"
                                autoFocus
                              />
                            ) : (
                              <span className="font-bold">{m.name}</span>
                            )}
                          </td>
                          <td className="py-1.5 w-28">
                            {editing?.id === m.id ? (
                              <select
                                value={editing.role}
                                onChange={e => setEditing({ ...editing, role: e.target.value as MemberRole })}
                                className="input"
                              >
                                <option value="member">member</option>
                                <option value="lead">lead</option>
                              </select>
                            ) : (
                              <span className={`badge ${m.role === 'lead' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>
                                {m.role}
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 w-20 text-center text-slate-500">{m.task_count} task</td>
                          <td className="py-1.5 w-40 text-right">
                            {editing?.id === m.id ? (
                              <>
                                <button onClick={saveEdit} disabled={submitting} className="text-emerald-600 hover:text-emerald-800 text-xs font-bold mr-3">Zapisz</button>
                                <button onClick={() => setEditing(null)} className="text-slate-500 hover:text-slate-800 text-xs">Anuluj</button>
                              </>
                            ) : (
                              <>
                                <button onClick={() => setEditing(m)} className="text-blue-600 hover:text-blue-800 text-xs font-bold mr-3">Edytuj</button>
                                <button onClick={() => remove(m)} disabled={submitting} className="text-rose-600 hover:text-rose-800 text-xs font-bold">Usuń</button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
            {filtered.length === 0 && (
              <div className="text-center text-slate-500 py-8">Brak członków.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
