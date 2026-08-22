import { useState, useEffect } from 'react';
import { TeamMember, MemberRole } from '../types';
import { api } from '../api';
import { formatMemberName } from '../utils';

interface Props {
  members: TeamMember[];
  projects: { slug: string; name: string }[];
  onCreate: (project_slug: string, name: string, role?: MemberRole) => Promise<unknown>;
  onUpdate: (id: number, data: { name?: string; role?: MemberRole }) => Promise<unknown>;
  onDelete: (id: number) => Promise<unknown>;
  onClose: () => void;
}

export function MemberManager({ members, projects, onCreate, onUpdate, onDelete, onClose }: Props) {
  const [activeTab, setActiveTab] = useState<'members' | 'invitations'>('members');
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [filterProject, setFilterProject] = useState<string>('');
  const [form, setForm] = useState<{ project_slug: string; name: string; role: MemberRole }>({
    project_slug: '', name: '', role: 'member',
  });

  // Invitations state (HUB-59)
  const [inviteForm, setInviteForm] = useState<{ project_slug: string; identifier: string; role: MemberRole; message: string }>({
    project_slug: '', identifier: '', role: 'member', message: '',
  });
  const [invitations, setInvitations] = useState<any[]>([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadInvitations(slug?: string) {
    const targetSlug = slug || filterProject || (projects[0]?.slug ?? '');
    if (!targetSlug) return;
    setLoadingInvites(true);
    try {
      const data = await api.invitations.list(targetSlug);
      setInvitations(data);
    } catch {
      setInvitations([]);
    } finally {
      setLoadingInvites(false);
    }
  }

  useEffect(() => {
    if (activeTab === 'invitations') {
      loadInvitations();
    }
  }, [activeTab, filterProject]);

  async function handleSendInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteForm.project_slug || !inviteForm.identifier.trim()) {
      setError('Wybierz projekt i podaj HID lub e-mail');
      return;
    }
    setSubmitting(true);
    setError(null);
    setInviteSuccess(null);
    try {
      const isEmail = inviteForm.identifier.includes('@');
      await api.invitations.create(inviteForm.project_slug, {
        email: isEmail ? inviteForm.identifier.trim() : undefined,
        hid: !isEmail ? inviteForm.identifier.trim() : undefined,
        role: inviteForm.role,
        message: inviteForm.message.trim() || undefined,
      });
      setInviteSuccess(`Wysłano zaproszenie do ${inviteForm.identifier}`);
      setInviteForm({ project_slug: inviteForm.project_slug, identifier: '', role: 'member', message: '' });
      await loadInvitations(inviteForm.project_slug);
    } catch (err: any) {
      setError(err.message || 'Błąd wysyłania zaproszenia');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevokeInvite(id: number) {
    if (!confirm('Czy na pewno chcesz anulować to zaproszenie?')) return;
    try {
      await api.invitations.revoke(id);
      setInvitations(prev => prev.filter(i => i.id !== id));
    } catch (err: any) {
      setError(err.message || 'Błąd anulowania zaproszenia');
    }
  }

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
    if (!confirm(`Usunąć członka "${formatMemberName(m.name)}" z projektu ${m.project_slug}?`)) return;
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
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-black">Zarządzanie zespołem</h2>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-bold">
              <button
                onClick={() => setActiveTab('members')}
                className={`px-3 py-1 rounded transition-all ${activeTab === 'members' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
              >
                Członkowie ({members.length})
              </button>
              <button
                onClick={() => setActiveTab('invitations')}
                className={`px-3 py-1 rounded transition-all ${activeTab === 'invitations' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
              >
                Zaproszenia (HID / Email)
              </button>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-900 text-2xl leading-none">×</button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {error && <div className="p-3 bg-rose-50 text-rose-700 rounded-lg text-sm">{error}</div>}
          {inviteSuccess && <div className="p-3 bg-emerald-50 text-emerald-700 rounded-lg text-sm font-bold">✓ {inviteSuccess}</div>}

          {activeTab === 'members' ? (
            <>
              {/* Dodaj nowego członka bezpośrednio */}
              <form onSubmit={addMember} className="card p-4 bg-slate-50">
                <div className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-3">Dodaj członka bezpośrednio</div>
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

              {/* Tabela członków */}
              <div className="space-y-4">
                {Object.keys(byProject).sort().map(projSlug => {
                  const projName = projects.find(p => p.slug === projSlug)?.name || projSlug;
                  const projMembers = byProject[projSlug];
                  return (
                    <div key={projSlug} className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
                      <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black uppercase tracking-wider text-slate-800">{projSlug}</span>
                          <span className="text-xs text-slate-500 font-medium">— {projName}</span>
                        </div>
                        <span className="badge bg-slate-200/70 text-slate-700 font-semibold text-xs">
                          {projMembers.length} {projMembers.length === 1 ? 'członek' : 'członków'}
                        </span>
                      </div>
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50/50 text-left">
                            <th className="py-2 px-4">Członek</th>
                            <th className="py-2 px-3 w-32">Rola</th>
                            <th className="py-2 px-3 w-28 text-center">Zadania</th>
                            <th className="py-2 px-4 w-36 text-right">Akcje</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {projMembers.map(m => (
                            <tr key={m.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="py-2.5 px-4">
                                {editing?.id === m.id ? (
                                  <input
                                    value={editing.name}
                                    onChange={e => setEditing({ ...editing, name: e.target.value })}
                                    className="input text-xs !py-1.5"
                                    autoFocus
                                  />
                                ) : (
                                  <div className="flex items-center gap-2">
                                    <span className="text-slate-400">👤</span>
                                    <span className="font-bold text-slate-800">{formatMemberName(m.name)}</span>
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3">
                                {editing?.id === m.id ? (
                                  <select
                                    value={editing.role}
                                    onChange={e => setEditing({ ...editing, role: e.target.value as MemberRole })}
                                    className="input text-xs !py-1.5"
                                  >
                                    <option value="member">member</option>
                                    <option value="lead">lead</option>
                                  </select>
                                ) : (
                                  <span className={`badge text-xs ${m.role === 'lead' ? 'bg-amber-100 text-amber-800 font-bold border-amber-200' : 'bg-slate-100 text-slate-600'}`}>
                                    {m.role}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className="inline-block px-2 py-0.5 rounded font-mono text-xs bg-slate-100 text-slate-600 font-medium">
                                  {m.task_count ?? 0} zad.
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-right">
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
                  <div className="text-center text-slate-500 py-8 bg-slate-50 rounded-xl border border-slate-200">Brak członków.</div>
                )}
              </div>
            </>
          ) : (
            /* Zakładka Zaproszeń (HUB-59) */
            <div className="space-y-4">
              <form onSubmit={handleSendInvite} className="card p-4 bg-indigo-50/50 border border-indigo-200 space-y-3">
                <div className="text-xs uppercase tracking-wider font-bold text-indigo-950 flex items-center gap-1.5">
                  <span>✉️</span>
                  <span>Wyślij oficjalne zaproszenie do projektu (po HID lub e-mail)</span>
                </div>
                <p className="text-xs text-slate-600">
                  Użytkownik po zalogowaniu kontem Hubsys WDO otrzyma powiadomienie na banerze głównym i będzie mógł zaakceptować lub odrzucić zaproszenie.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <select
                    value={inviteForm.project_slug}
                    onChange={e => {
                      const slug = e.target.value;
                      setInviteForm(f => ({ ...f, project_slug: slug }));
                      if (slug) loadInvitations(slug);
                    }}
                    className="input sm:col-span-4"
                    required
                  >
                    <option value="">— Wybierz projekt —</option>
                    {projects.map(p => <option key={p.slug} value={p.slug}>{(p as any).prefix ? `${(p as any).prefix} · ` : ''}{p.name}</option>)}
                  </select>

                  <input
                    type="text"
                    value={inviteForm.identifier}
                    onChange={e => setInviteForm(f => ({ ...f, identifier: e.target.value }))}
                    placeholder="Numer HID (np. HID-1024-5544) lub e-mail"
                    className="input sm:col-span-5 font-mono text-xs"
                    required
                  />

                  <select
                    value={inviteForm.role}
                    onChange={e => setInviteForm(f => ({ ...f, role: e.target.value as MemberRole }))}
                    className="input sm:col-span-3"
                  >
                    <option value="member">Rola: member</option>
                    <option value="lead">Rola: lead</option>
                  </select>

                  <input
                    type="text"
                    value={inviteForm.message}
                    onChange={e => setInviteForm(f => ({ ...f, message: e.target.value }))}
                    placeholder="Opcjonalna wiadomość do zaproszenia..."
                    className="input sm:col-span-10"
                  />

                  <button
                    type="submit"
                    disabled={submitting || !inviteForm.project_slug || !inviteForm.identifier.trim()}
                    className="btn-primary sm:col-span-2 !py-2 !text-xs flex items-center justify-center gap-1"
                  >
                    {submitting ? 'Wysyłanie...' : 'Wyślij zaproszenie'}
                  </button>
                </div>
              </form>

              {/* Lista wysłanych zaproszeń */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs uppercase font-bold text-slate-700 tracking-wider">
                    Wysłane zaproszenia ({invitations.length})
                  </h3>
                  {inviteForm.project_slug && (
                    <button
                      onClick={() => loadInvitations(inviteForm.project_slug)}
                      className="text-xs text-blue-600 hover:underline font-bold"
                    >
                      Odśwież
                    </button>
                  )}
                </div>

                {loadingInvites ? (
                  <div className="text-center py-6 text-slate-400 text-xs font-bold">Ładowanie zaproszeń...</div>
                ) : invitations.length === 0 ? (
                  <div className="text-center py-8 bg-slate-50 rounded-xl border border-slate-200 text-slate-400 text-xs">
                    Brak aktywnych zaproszeń dla wybranego projektu
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 bg-white">
                    {invitations.map(inv => (
                      <div key={inv.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-slate-900">{inv.invitee_hid || inv.invitee_email || 'Użytkownik'}</span>
                          <span className="badge bg-slate-100 text-slate-600">{inv.role}</span>
                          <span className={`badge ${
                            inv.status === 'accepted' ? 'bg-emerald-100 text-emerald-700' :
                            inv.status === 'declined' ? 'bg-rose-100 text-rose-700' :
                            'bg-amber-100 text-amber-700'
                          }`}>
                            {inv.status === 'pending' ? 'Oczekuje na akceptację' : inv.status}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-slate-400">
                          <span>Wygasa: {new Date(inv.expires_at).toLocaleDateString('pl-PL', { year: '2-digit', month: '2-digit', day: '2-digit' } as any)}</span>
                          {inv.status === 'pending' && (
                            <button
                              onClick={() => handleRevokeInvite(inv.id)}
                              className="text-rose-600 hover:text-rose-800 font-bold ml-2"
                            >
                              Anuluj
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
