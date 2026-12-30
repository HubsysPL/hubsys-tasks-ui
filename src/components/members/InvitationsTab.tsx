import { useState, useEffect } from 'react';
import { MemberRole } from '../../types';
import { api } from '../../api';
import { formatShortDate } from '../../utils';
import { InlineConfirm } from '../common/InlineConfirm';

interface InvitationRow {
  id: number | string;
  project_slug: string;
  invitee_hid: string | null;
  invitee_email: string | null;
  role: string;
  status: string;
  message: string | null;
  created_at: string;
  expires_at: string;
  inviter_name: string | null;
}

interface Props {
  projects: { slug: string; name: string; prefix?: string }[];
  defaultProjectSlug: string;
  canManage: boolean;
  onError: (msg: string | null) => void;
  onSuccess: (msg: string | null) => void;
}

export function InvitationsTab({ projects, defaultProjectSlug, canManage, onError, onSuccess }: Props) {
  const [form, setForm] = useState<{ project_slug: string; identifier: string; role: MemberRole; message: string }>({
    project_slug: defaultProjectSlug,
    identifier: '',
    role: 'member',
    message: '',
  });
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmRevokeId, setConfirmRevokeId] = useState<number | string | null>(null);

  async function loadInvitations(slug?: string) {
    const targetSlug = slug || form.project_slug || defaultProjectSlug || (projects[0]?.slug ?? '');
    if (!targetSlug) return;
    setLoading(true);
    try {
      const data = await api.invitations.list(targetSlug);
      setInvitations(data);
    } catch {
      setInvitations([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadInvitations(defaultProjectSlug || projects[0]?.slug);
  }, [defaultProjectSlug]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!canManage) return;
    if (!form.project_slug || !form.identifier.trim()) {
      onError('Wybierz projekt i podaj HID lub e-mail.');
      return;
    }
    setSubmitting(true);
    onError(null);
    onSuccess(null);
    try {
      const isEmail = form.identifier.includes('@');
      await api.invitations.create(form.project_slug, {
        email: isEmail ? form.identifier.trim() : undefined,
        hid: !isEmail ? form.identifier.trim() : undefined,
        role: form.role,
        message: form.message.trim() || undefined,
      });
      onSuccess(`Wysłano zaproszenie do ${form.identifier.trim()}`);
      setForm(prev => ({ ...prev, identifier: '', message: '' }));
      await loadInvitations(form.project_slug);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Błąd wysyłania zaproszenia');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevoke(id: number | string) {
    setSubmitting(true);
    onError(null);
    try {
      await api.invitations.revoke(id);
      setInvitations(prev => prev.filter(i => i.id !== id));
      setConfirmRevokeId(null);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Błąd anulowania zaproszenia');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {canManage ? (
        <form onSubmit={handleSend} className="card p-4 bg-indigo-50/50 border border-indigo-200 space-y-3">
          <div className="text-xs uppercase tracking-wider font-bold text-indigo-950 flex items-center gap-1.5">
            <span>✉️</span>
            <span>Wyślij zaproszenie do projektu (po HID lub e-mail)</span>
          </div>
          <p className="text-xs text-slate-600">
            Zaproszony użytkownik po zalogowaniu automatycznie uzyska dostęp do projektu z wybraną rolą.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <select
              value={form.project_slug}
              onChange={e => {
                const slug = e.target.value;
                setForm(f => ({ ...f, project_slug: slug }));
                if (slug) loadInvitations(slug);
              }}
              className="input sm:col-span-4"
              required
            >
              <option value="">— Wybierz projekt —</option>
              {projects.map(p => (
                <option key={p.slug} value={p.slug}>
                  {p.prefix ? `${p.prefix} · ` : ''}{p.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={form.identifier}
              onChange={e => setForm(f => ({ ...f, identifier: e.target.value }))}
              placeholder="Numer HID lub adres e-mail"
              className="input sm:col-span-5 font-mono text-xs"
              required
            />

            <select
              value={form.role}
              onChange={e => setForm(f => ({ ...f, role: e.target.value as MemberRole }))}
              className="input sm:col-span-3"
            >
              <option value="member">Rola: member</option>
              <option value="lead">Rola: lead</option>
            </select>

            <input
              type="text"
              value={form.message}
              onChange={e => setForm(f => ({ ...f, message: e.target.value }))}
              placeholder="Opcjonalna wiadomość do zaproszenia..."
              className="input sm:col-span-10"
            />

            <button
              type="submit"
              disabled={submitting || !form.project_slug || !form.identifier.trim()}
              className="btn-primary sm:col-span-2 !py-2 !text-xs flex items-center justify-center gap-1"
            >
              {submitting ? 'Wysyłanie...' : 'Wyślij'}
            </button>
          </div>
        </form>
      ) : (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 font-medium">
          Wysyłanie i anulowanie zaproszeń wymaga uprawnień administratora lub właściciela.
        </div>
      )}

      {confirmRevokeId !== null && (
        <InlineConfirm
          message="Czy na pewno chcesz anulować to zaproszenie?"
          confirmLabel="Anuluj zaproszenie"
          busy={submitting}
          onCancel={() => setConfirmRevokeId(null)}
          onConfirm={() => handleRevoke(confirmRevokeId)}
        />
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs uppercase font-bold text-slate-700 tracking-wider">
            Wysłane zaproszenia ({invitations.length})
          </h3>
          {form.project_slug && (
            <button
              type="button"
              onClick={() => loadInvitations(form.project_slug)}
              className="text-xs text-blue-600 hover:underline font-bold"
            >
              Odśwież
            </button>
          )}
        </div>

        {loading ? (
          <div className="text-center py-6 text-slate-400 text-xs font-bold">Ładowanie zaproszeń...</div>
        ) : invitations.length === 0 ? (
          <div className="text-center py-8 bg-slate-50 rounded-xl border border-slate-200 text-slate-400 text-xs">
            Brak aktywnych zaproszeń dla wybranego projektu
          </div>
        ) : (
          <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100 bg-white">
            {invitations.map(inv => (
              <div key={inv.id} className="p-3 flex items-center justify-between gap-3 text-xs flex-wrap">
                <div className="flex items-center gap-2.5">
                  <span className="font-bold text-slate-900">{inv.invitee_hid || inv.invitee_email || 'Użytkownik'}</span>
                  <span className="badge bg-slate-100 text-slate-600">{inv.role}</span>
                  <span className={`badge ${
                    inv.status === 'accepted' ? 'bg-emerald-100 text-emerald-700' :
                    inv.status === 'declined' ? 'bg-rose-100 text-rose-700' :
                    'bg-amber-100 text-amber-700'
                  }`}>
                    {inv.status === 'pending' ? 'Oczekuje' : inv.status}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-slate-400">
                  <span>Wygasa: {formatShortDate(inv.expires_at)}</span>
                  {canManage && inv.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => setConfirmRevokeId(inv.id)}
                      className="text-rose-600 hover:text-rose-800 font-bold"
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
  );
}
