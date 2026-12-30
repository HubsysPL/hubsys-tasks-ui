import { PendingInvitation } from '../../types';

interface Props {
  invitations: PendingInvitation[];
  onAccept: (id: number | string) => Promise<void>;
  onDecline: (id: number | string) => Promise<void>;
  onDismiss: () => void;
}

export function PendingInvitationsModal({ invitations, onAccept, onDecline, onDismiss }: Props) {
  if (invitations.length === 0) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="card w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-black">📩 Zaproszenia ({invitations.length})</h2>
          <button
            type="button"
            onClick={onDismiss}
            className="btn-ghost !p-1.5"
            title="Zamknij (zaproszenia pozostaną na serwerze)"
          >
            ✕
          </button>
        </div>

        <div className="space-y-3 max-h-96 overflow-y-auto">
          {invitations.map(inv => (
            <div key={inv.id} className="p-3 bg-blue-50 rounded-lg border border-blue-200">
              <div className="mb-2">
                <div className="font-bold text-sm text-slate-900">
                  {inv.project_prefix} · {inv.project_name}
                </div>
                <div className="text-xs text-slate-600 mt-1">
                  od <strong>{inv.inviter_name || 'ktoś'}</strong> · rola: <span className="font-mono">{inv.role}</span>
                </div>
                {inv.message && (
                  <div className="text-xs text-slate-500 italic mt-1">"{inv.message}"</div>
                )}
              </div>
              <div className="flex gap-2 mt-2">
                <button type="button" onClick={() => onAccept(inv.id)} className="btn-primary !text-xs !py-1.5 flex-1">
                  ✓ Akceptuj
                </button>
                <button type="button" onClick={() => onDecline(inv.id)} className="btn-ghost !text-xs !py-1.5 flex-1">
                  ✗ Odrzuć
                </button>
              </div>
            </div>
          ))}
        </div>

        <p className="text-xs text-slate-500 mt-4 text-center">
          Zaproszenia wygasają po 14 dniach.
        </p>
      </div>
    </div>
  );
}
