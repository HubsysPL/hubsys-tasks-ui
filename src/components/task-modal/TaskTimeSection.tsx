import { useState } from 'react';
import { formatShortDateTime } from '../../utils';

export interface TimeEntryItem {
  id: number | string;
  minutes: number;
  note: string | null;
  agent_name: string;
  started_at: string;
}

interface Props {
  entries: TimeEntryItem[];
  estimateMin?: number | null;
  canEdit: boolean;
  onLog: (minutes: number, note?: string) => Promise<void>;
}

export function TaskTimeSection({ entries, estimateMin, canEdit, onLog }: Props) {
  const [minutes, setMinutes] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleLog() {
    const val = Number(minutes);
    if (!val || val <= 0) return;
    setSubmitting(true);
    try {
      await onLog(val, note.trim() || undefined);
      setMinutes('');
      setNote('');
    } finally {
      setSubmitting(false);
    }
  }

  const totalMinutes = entries.reduce((sum, e) => sum + e.minutes, 0);

  return (
    <div>
      <label className="label block mb-2">
        Czas ({totalMinutes} min{estimateMin ? ` / ${estimateMin} min est.` : ''})
      </label>

      {canEdit && (
        <div className="flex gap-2 mb-3">
          <input
            className="input w-24"
            type="number"
            min="1"
            value={minutes}
            onChange={e => setMinutes(e.target.value)}
            placeholder="min"
          />
          <input
            className="input"
            value={note}
            onChange={e => setNote(e.target.value)}
            placeholder="Co zrobiłeś..."
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleLog();
              }
            }}
          />
          <button
            type="button"
            onClick={handleLog}
            disabled={submitting || !minutes}
            className="btn-ghost shrink-0"
          >
            Log
          </button>
        </div>
      )}

      {entries.length > 0 ? (
        <ul className="space-y-1.5 max-h-40 overflow-y-auto">
          {entries.map(e => (
            <li key={e.id} className="p-2 bg-emerald-50 rounded-lg border border-emerald-200">
              <div className="flex items-center justify-between gap-2">
                <span className="badge bg-emerald-100 text-emerald-700">{e.minutes} min</span>
                <span className="text-xs text-slate-500">{e.agent_name}</span>
                <span className="text-[10px] text-slate-400 font-mono">{formatShortDateTime(e.started_at)}</span>
              </div>
              {e.note && <p className="text-xs text-slate-600 mt-1">{e.note}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-sm text-slate-400 italic">Brak wpisów czasu</div>
      )}
    </div>
  );
}
