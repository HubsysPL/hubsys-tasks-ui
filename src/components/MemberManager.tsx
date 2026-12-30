import { useState } from 'react';
import { TeamMember, MemberRole, OrganizationMember, OrganizationRole } from '../types';
import { api } from '../api';
import { formatMemberName } from '../utils';
import { UserAvatar } from './common/UserAvatar';
import { InlineConfirm } from './common/InlineConfirm';
import { InvitationsTab } from './members/InvitationsTab';

interface Props {
  members: TeamMember[];
  orgMembers?: OrganizationMember[];
  activeOrgId?: string | null;
  canManage: boolean;
  projects: { slug: string; name: string; prefix?: string }[];
  onCreate: (project_slug: string, name: string, role?: MemberRole) => Promise<unknown>;
  onUpdate: (id: number | string, data: { name?: string; role?: MemberRole }) => Promise<unknown>;
  onDelete: (id: number | string) => Promise<unknown>;
  onReloadMembers: () => Promise<unknown>;
  onClose: () => void;
}

const ORG_ROLE_OPTIONS: OrganizationRole[] = ['owner', 'admin', 'member', 'viewer'];

export function MemberManager({
  members,
  orgMembers = [],
  activeOrgId,
  canManage,
  projects,
  onCreate,
  onUpdate,
  onDelete,
  onReloadMembers,
  onClose,
}: Props) {
  const [activeTab, setActiveTab] = useState<'members' | 'invitations'>('members');
  const [editing, setEditing] = useState<TeamMember | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ kind: 'project' | 'org'; id: number | string; label: string } | null>(null);
  const [filterProject, setFilterProject] = useState<string>('');
  const [form, setForm] = useState<{ project_slug: string; name: string; role: MemberRole }>({
    project_slug: '',
    name: '',
    role: 'member',
  });
  const [orgEmail, setOrgEmail] = useState('');
  const [orgRole, setOrgRole] = useState<OrganizationRole>('member');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isOrgMode = Boolean(activeOrgId && orgMembers.length > 0 && members.every(m => !m.project_slug));
  const filtered = filterProject ? members.filter(m => m.project_slug === filterProject) : members;

  async function addProjectMember(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    if (!form.project_slug || !form.name.trim()) {
      setError('Projekt i nazwa członka są wymagane.');
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await onCreate(form.project_slug, form.name.trim(), form.role);
      setForm(prev => ({ ...prev, name: '', role: 'member' }));
      setSuccess('Dodano członka do projektu.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Błąd dodawania członka');
    } finally {
      setSubmitting(false);
    }
  }

  async function addOrgMember(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage || !activeOrgId || !orgEmail.trim()) return;
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await api.organizations.addMember(activeOrgId, { email: orgEmail.trim(), role: orgRole });
      setOrgEmail('');
      setOrgRole('member');
      setSuccess('Zaktualizowano członkostwo w organizacji.');
      await onReloadMembers();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Błąd dodawania członka organizacji');
    } finally {
      setSubmitting(false);
    }
  }

  async function saveEdit() {
    if (!editing || !canManage) return;
    setSubmitting(true);
    setError(null);
    try {
      await onUpdate(editing.id, { name: editing.name, role: editing.role });
      setEditing(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Błąd aktualizacji');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmedDelete() {
    if (!confirmDelete || !canManage) return;
    setSubmitting(true);
    setError(null);
    try {
      if (confirmDelete.kind === 'org' && activeOrgId) {
        await api.organizations.removeMember(activeOrgId, String(confirmDelete.id));
        await onReloadMembers();
      } else {
        await onDelete(confirmDelete.id);
      }
      setConfirmDelete(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Błąd usuwania członka');
    } finally {
      setSubmitting(false);
    }
  }

  const byProject: Record<string, TeamMember[]> = {};
  for (const m of filtered) {
    const key = m.project_slug || 'organizacja';
    (byProject[key] ??= []).push(m);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div className="card w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-black">Zarządzanie zespołem</h2>
            {!canManage && (
              <span className="badge bg-amber-100 text-amber-800 border border-amber-200 text-[10px]">
                Tylko odczyt
              </span>
            )}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveTab('members')}
                className={`px-3 py-1 rounded transition-all ${activeTab === 'members' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
              >
                Członkowie ({isOrgMode ? orgMembers.length : members.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('invitations')}
                className={`px-3 py-1 rounded transition-all ${activeTab === 'invitations' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}
              >
                Zaproszenia (HID / Email)
              </button>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-900 text-2xl leading-none">×</button>
        </div>

        <div className="p-6 overflow-y-auto flex-1 space-y-4">
          {error && <div className="p-3 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold">⚠ {error}</div>}
          {success && <div className="p-3 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-bold">✓ {success}</div>}

          {confirmDelete && (
            <InlineConfirm
              message={`Usunąć członka "${confirmDelete.label}"?`}
              confirmLabel="Usuń"
              busy={submitting}
              onCancel={() => setConfirmDelete(null)}
              onConfirm={handleConfirmedDelete}
            />
          )}

          {activeTab === 'members' ? (
            isOrgMode ? (
              <>
                {canManage && (
                  <form onSubmit={addOrgMember} className="card p-4 bg-slate-50">
                    <div className="text-xs uppercase tracking-wider font-bold text-slate-500 mb-3">
                      Dodaj członka do organizacji (po adresie e-mail)
                    </div>
                    <div className="grid grid-cols-12 gap-2">
                      <input
                        type="email"
                        value={orgEmail}
                        onChange={e => setOrgEmail(e.target.value)}
                        placeholder="uzytkownik@organizacja.pl"
                        className="input col-span-7"
                        required
                      />
                      <select
                        value={orgRole}
                        onChange={e => setOrgRole(e.target.value as OrganizationRole)}
                        className="input col-span-3"
                      >
                        {ORG_ROLE_OPTIONS.map(r => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                      <button type="submit" disabled={submitting} className="btn-primary col-span-2 !text-xs">
                        Dodaj
                      </button>
                    </div>
                  </form>
                )}

                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50/50 text-left">
                        <th className="py-2.5 px-4">Członek</th>
                        <th className="py-2.5 px-3 w-32">Rola</th>
                        {canManage && <th className="py-2.5 px-4 w-28 text-right">Akcje</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {orgMembers.map(om => (
                        <tr key={om.id} className="hover:bg-slate-50/50">
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <UserAvatar name={om.name} avatarUrl={om.avatar_url} size="sm" />
                              <div>
                                <div className="font-bold text-slate-800">{formatMemberName(om.name)}</div>
                                {om.email && <div className="text-[11px] text-slate-400 font-mono">{om.email}</div>}
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`badge text-xs ${om.role === 'owner' || om.role === 'admin' ? 'bg-amber-100 text-amber-800 font-bold border-amber-200' : 'bg-slate-100 text-slate-600'}`}>
                              {om.role}
                            </span>
                          </td>
                          {canManage && (
                            <td className="py-2.5 px-4 text-right">
                              <button
                                type="button"
                                disabled={submitting}
                                onClick={() => setConfirmDelete({ kind: 'org', id: om.id, label: formatMemberName(om.name) })}
                                className="text-rose-600 hover:text-rose-800 text-xs font-bold"
                              >
                                Usuń
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <>
                {canManage && (
                  <form onSubmit={addProjectMember} className="card p-4 bg-slate-50">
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
                        placeholder="Imię i nazwisko"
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
                )}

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
                              {canManage && <th className="py-2 px-4 w-36 text-right">Akcje</th>}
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
                                    <div className="flex items-center gap-2.5">
                                      <UserAvatar name={m.name} avatarUrl={m.avatar_url} size="sm" />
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
                                {canManage && (
                                  <td className="py-2.5 px-4 text-right">
                                    {editing?.id === m.id ? (
                                      <>
                                        <button type="button" onClick={saveEdit} disabled={submitting} className="text-emerald-600 hover:text-emerald-800 text-xs font-bold mr-3">Zapisz</button>
                                        <button type="button" onClick={() => setEditing(null)} className="text-slate-500 hover:text-slate-800 text-xs">Anuluj</button>
                                      </>
                                    ) : (
                                      <>
                                        <button type="button" onClick={() => setEditing(m)} className="text-blue-600 hover:text-blue-800 text-xs font-bold mr-3">Edytuj</button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDelete({ kind: 'project', id: m.id, label: `${formatMemberName(m.name)} (${m.project_slug})` })}
                                          disabled={submitting}
                                          className="text-rose-600 hover:text-rose-800 text-xs font-bold"
                                        >
                                          Usuń
                                        </button>
                                      </>
                                    )}
                                  </td>
                                )}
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
            )
          ) : (
            <InvitationsTab
              projects={projects}
              defaultProjectSlug={filterProject}
              canManage={canManage}
              onError={setError}
              onSuccess={setSuccess}
            />
          )}
        </div>
      </div>
    </div>
  );
}
