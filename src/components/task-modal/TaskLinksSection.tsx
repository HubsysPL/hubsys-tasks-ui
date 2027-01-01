import { useState } from 'react';
import { TaskLink, LINK_TYPE_META } from '../../types';
import { renderInlineMd } from '../TaskCard';

interface Props {
  linksOut: TaskLink[];
  linksIn: TaskLink[];
  canEdit: boolean;
  onAdd: (targetId: string, type: TaskLink['link_type']) => Promise<void>;
  onRemove: (targetId: string, type: string) => Promise<void>;
}

export function TaskLinksSection({ linksOut, linksIn, canEdit, onAdd, onRemove }: Props) {
  const [target, setTarget] = useState('');
  const [linkType, setLinkType] = useState<TaskLink['link_type']>('relates_to');
  const [submitting, setSubmitting] = useState(false);

  async function handleAdd() {
    const trimmed = target.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      await onAdd(trimmed, linkType);
      setTarget('');
    } finally {
      setSubmitting(false);
    }
  }

  const total = linksOut.length + linksIn.length;

  return (
    <div>
      <label className="label block mb-2">Powiązania ({total})</label>

      {canEdit && (
        <div className="flex gap-2 mb-3">
          <select
            className="input w-36"
            value={linkType}
            onChange={e => setLinkType(e.target.value as TaskLink['link_type'])}
          >
            {Object.entries(LINK_TYPE_META).map(([k, v]) => (
              <option key={k} value={k}>{v.arrow} {v.label}</option>
            ))}
          </select>
          <input
            className="input"
            value={target}
            onChange={e => setTarget(e.target.value.toUpperCase())}
            placeholder="np. TAS-10"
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
            disabled={submitting || !target.trim()}
            className="btn-ghost shrink-0"
          >
            Link
          </button>
        </div>
      )}

      {total > 0 ? (
        <ul className="space-y-1.5">
          {linksOut.map(l => (
            <li key={`out-${l.id}-${l.link_type}`} className="flex items-center justify-between gap-2 p-2 bg-rose-50 rounded-lg border border-rose-200">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`badge shrink-0 ${LINK_TYPE_META[l.link_type].color}`}>
                  {LINK_TYPE_META[l.link_type].arrow} {LINK_TYPE_META[l.link_type].label}
                </span>
                <span className="font-mono text-sm shrink-0">{l.key || l.id}</span>
                <span className="text-sm text-slate-700 truncate" dangerouslySetInnerHTML={{ __html: renderInlineMd(l.title) }} />
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => onRemove(l.id, l.link_type)}
                  aria-label={`Usuń powiązanie ${l.key || l.id}`}
                  title="Usuń powiązanie"
                  className="text-slate-400 hover:text-rose-600 text-sm shrink-0"
                >
                  ×
                </button>
              )}
            </li>
          ))}
          {linksIn.map(l => (
            <li key={`in-${l.id}-${l.link_type}`} className="flex items-center justify-between gap-2 p-2 bg-amber-50 rounded-lg border border-amber-200">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`badge shrink-0 ${LINK_TYPE_META[l.link_type].color}`}>
                  {LINK_TYPE_META[l.link_type].arrow} {LINK_TYPE_META[l.link_type].label}
                </span>
                <span className="font-mono text-sm shrink-0">{l.key || l.id}</span>
                <span className="text-sm text-slate-700 truncate" dangerouslySetInnerHTML={{ __html: renderInlineMd(l.title) }} />
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => onRemove(l.id, l.link_type)}
                  aria-label={`Usuń powiązanie ${l.key || l.id}`}
                  title="Usuń powiązanie"
                  className="text-slate-400 hover:text-rose-600 text-sm shrink-0"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-sm text-slate-400 italic">Brak powiązań</div>
      )}
    </div>
  );
}
