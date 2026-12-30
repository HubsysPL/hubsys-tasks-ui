import { TeamMember } from '../../types';
import { formatMemberName } from '../../utils';
import { UserAvatar } from '../common/UserAvatar';

interface Props {
  members: TeamMember[];
  activeAssignee: string;
  onSelectAssignee: (name: string) => void;
}

export function TeamMembersBar({ members, activeAssignee, onSelectAssignee }: Props) {
  if (members.length === 0) return null;

  return (
    <div className="bg-white border-b border-slate-200">
      <div className="max-w-[1800px] mx-auto px-4 py-1.5 flex items-center gap-2 overflow-x-auto">
        <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 shrink-0">Zespół:</span>
        {members.map(m => {
          const cleanName = formatMemberName(m.name);
          const selected = activeAssignee === cleanName;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectAssignee(selected ? 'all' : cleanName)}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-xs border shrink-0 transition-colors cursor-pointer ${
                selected
                  ? 'bg-blue-50 text-blue-800 border-blue-300 shadow-2xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
              title={selected ? 'Kliknij, aby wyczyścić filtr osoby' : `Filtruj zadania: ${cleanName}`}
            >
              <UserAvatar name={m.name} avatarUrl={m.avatar_url} size="xs" />
              <span className="font-semibold">{cleanName}</span>
              {m.role !== 'member' && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 border border-amber-200">
                  {m.role}
                </span>
              )}
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-white/80 text-slate-600">
                {m.task_count ?? 0} zad.
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
