import { useMemo, useState } from 'react';
import { Assignee, AuthUser, TeamMember } from '../../types';
import { formatMemberName } from '../../utils';
import { UserAvatar } from '../common/UserAvatar';

interface Props {
  projectSlug: string;
  assignees: Assignee[];
  members: TeamMember[];
  currentUser?: AuthUser | null;
  canEdit: boolean;
  onAssign: (memberName: string) => Promise<void>;
  onUnassign: (memberId: number | string) => Promise<void>;
}

export function TaskAssigneesSection({
  projectSlug,
  assignees,
  members,
  currentUser,
  canEdit,
  onAssign,
  onUnassign,
}: Props) {
  const [selectedMember, setSelectedMember] = useState('');
  const [busy, setBusy] = useState(false);

  const currentUserName = currentUser ? formatMemberName(currentUser.name) : null;
  const isSelfAssigned = assignees.some(a => formatMemberName(a.name) === currentUserName);

  const avatarByName = useMemo(() => {
    const map = new Map<string, string | null>();
    if (currentUser?.avatar_url) {
      map.set(formatMemberName(currentUser.name).toLowerCase(), currentUser.avatar_url);
    }
    members.forEach(m => {
      if (m.avatar_url) {
        map.set(formatMemberName(m.name).toLowerCase(), m.avatar_url);
      }
    });
    return map;
  }, [members, currentUser]);

  const candidates = useMemo(() => {
    const map = new Map<string, TeamMember>();
    members.forEach(m => {
      const clean = formatMemberName(m.name);
      if (!map.has(clean) || m.project_slug === projectSlug) {
        map.set(clean, m);
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      if (a.project_slug === projectSlug && b.project_slug !== projectSlug) return -1;
      if (a.project_slug !== projectSlug && b.project_slug === projectSlug) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [members, projectSlug]);

  async function assignSelected(name: string) {
    if (!name) return;
    setBusy(true);
    try {
      await onAssign(name);
      setSelectedMember('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="label mb-0">Przydzieleni ({assignees.length})</label>
        {canEdit && currentUser && !isSelfAssigned && (
          <button
            type="button"
            disabled={busy}
            onClick={() => assignSelected(currentUser.name)}
            className="text-xs text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 hover:underline cursor-pointer"
          >
            <span>🙋 Przypisz mnie do zadania</span>
          </button>
        )}
      </div>

      {canEdit && (
        <div className="flex gap-2 mb-3">
          <select
            className="input"
            value={selectedMember}
            onChange={e => setSelectedMember(e.target.value)}
          >
            <option value="">Wybierz członka zespołu...</option>
            {currentUser && (
              <option value={currentUser.name}>
                ⭐ {formatMemberName(currentUser.name)} (Ja)
              </option>
            )}
            {candidates.map(m => (
              <option key={m.id} value={m.name}>
                {formatMemberName(m.name)}
                {m.project_slug && m.project_slug !== projectSlug ? ` [${m.project_slug.toUpperCase()}]` : ''}
                {m.role !== 'member' ? ` (${m.role})` : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy || !selectedMember}
            onClick={() => assignSelected(selectedMember)}
            className="btn-ghost shrink-0"
          >
            Przydziel
          </button>
        </div>
      )}

      {assignees.length > 0 ? (
        <ul className="space-y-1.5">
          {assignees.map(a => {
            const avatar = a.avatar_url ?? avatarByName.get(formatMemberName(a.name).toLowerCase()) ?? null;
            return (
              <li key={a.id} className="flex items-center justify-between gap-2 p-2 bg-blue-50 rounded-lg border border-blue-200">
                <span className="flex items-center gap-2 text-sm font-bold text-blue-800 min-w-0">
                  <UserAvatar name={a.name} avatarUrl={avatar} size="xs" />
                  <span className="truncate">{formatMemberName(a.name)}</span>
                  {a.role !== 'member' && <span className="opacity-60 text-xs">({a.role})</span>}
                </span>
                {canEdit && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onUnassign(a.id)}
                    aria-label={`Usuń przypisanie ${formatMemberName(a.name)}`}
                    title="Usuń przypisanie"
                    className="text-slate-400 hover:text-rose-600 text-sm shrink-0"
                  >
                    ×
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="text-sm text-slate-400 italic">Brak przydzielonych osób</div>
      )}
    </div>
  );
}
