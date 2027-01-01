import { useState } from 'react';
import { TaskNote } from '../../types';
import { formatShortDateTime } from '../../utils';

interface Props {
  notes: TaskNote[];
  loading: boolean;
  canEdit: boolean;
  onAdd: (text: string) => Promise<void>;
  onEdit: (noteId: number | string, text: string) => Promise<void>;
  onDelete: (noteId: number | string) => Promise<void>;
}

export function TaskNotesSection({ notes, loading, canEdit, onAdd, onEdit, onDelete }: Props) {
  const [newNote, setNewNote] = useState('');
  const [editingId, setEditingId] = useState<number | string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleAdd() {
    const trimmed = newNote.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      await onAdd(trimmed);
      setNewNote('');
    } finally {
      setBusy(false);
    }
  }

  async function commitEdit(note: TaskNote) {
    const trimmed = editDraft.trim();
    setEditingId(null);
    if (!trimmed || trimmed === note.note) return;
    await onEdit(note.id, trimmed);
  }

  return (
    <div>
      <label className="label block mb-2">Notatki ({notes.length})</label>

      {canEdit && (
        <div className="flex gap-2 mb-3">
          <input
            className="input"
            value={newNote}
            onChange={e => setNewNote(e.target.value)}
            placeholder="Dodaj notatkę..."
            onKeyDown={e => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
          />
          <button
            type="button"
            disabled={busy || !newNote.trim()}
            onClick={handleAdd}
            className="btn-ghost shrink-0"
          >
            Dodaj
          </button>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-slate-400 italic">Ładowanie...</div>
      ) : notes.length === 0 ? (
        <div className="text-sm text-slate-400 italic">Brak notatek</div>
      ) : (
        <ul className="space-y-2">
          {notes.map(n => (
            <li key={n.id} className="flex items-start justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
              <div className="flex-1 min-w-0">
                {editingId === n.id && canEdit ? (
                  <input
                    type="text"
                    value={editDraft}
                    onChange={e => setEditDraft(e.target.value)}
                    autoFocus
                    onKeyDown={e => {
                      if (e.key === 'Enter') commitEdit(n);
                      else if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        setEditingId(null);
                      }
                    }}
                    onBlur={() => commitEdit(n)}
                    className="input w-full text-sm"
                  />
                ) : (
                  <p
                    className={`text-sm text-slate-700 whitespace-pre-wrap -m-1 p-1 rounded ${canEdit ? 'cursor-pointer hover:bg-slate-100' : ''}`}
                    onClick={() => {
                      if (!canEdit) return;
                      setEditingId(n.id);
                      setEditDraft(n.note);
                    }}
                    title={canEdit ? 'Kliknij, aby edytować' : undefined}
                  >
                    {n.note}
                  </p>
                )}
                <p className="text-[10px] text-slate-400 mt-1 font-mono">{formatShortDateTime(n.created_at)}</p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => onDelete(n.id)}
                  aria-label="Usuń notatkę"
                  className="text-slate-400 hover:text-rose-600 text-sm shrink-0"
                  title="Usuń notatkę"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
