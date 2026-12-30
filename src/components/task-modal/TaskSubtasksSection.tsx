import { useState } from 'react';
import { Task } from '../../types';
import { renderInlineMd } from '../TaskCard';

interface Props {
  subtasks: Task[];
  canEdit: boolean;
  onAdd: (title: string) => Promise<void>;
}

export function TaskSubtasksSection({ subtasks, canEdit, onAdd }: Props) {
  const [title, setTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleAdd() {
    const trimmed = title.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      await onAdd(trimmed);
      setTitle('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <label className="label block mb-2">
        Subtaski ({subtasks.filter(s => s.status === 'DONE').length}/{subtasks.length})
      </label>

      {canEdit && (
        <div className="flex gap-2 mb-3">
          <input
            className="input"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Tytuł subtaska..."
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={submitting || !title.trim()}
            className="btn-ghost shrink-0"
          >
            Dodaj
          </button>
        </div>
      )}

      {subtasks.length > 0 ? (
        <ul className="space-y-1.5">
          {subtasks.map(s => (
            <li
              key={s.id}
              className={`flex items-center justify-between gap-2 p-2 rounded-lg border ${
                s.status === 'DONE'
                  ? 'bg-emerald-50 border-emerald-200 opacity-60'
                  : 'bg-cyan-50 border-cyan-200'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className={`badge ${s.status === 'DONE' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-700'} font-mono shrink-0`}>
                  {s.key || s.id}
                </span>
                <span className="text-sm font-medium truncate" dangerouslySetInnerHTML={{ __html: renderInlineMd(s.title) }} />
              </div>
              <span className="text-xs text-slate-500 shrink-0">{s.status}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-sm text-slate-400 italic">Brak subtasków</div>
      )}
    </div>
  );
}
