import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Props {
  value: string;
  canEdit: boolean;
  onChange: (value: string) => void;
}

export function TaskDescriptionField({ value, canEdit, onChange }: Props) {
  const [tab, setTab] = useState<'write' | 'preview'>(canEdit ? 'write' : 'preview');
  const activeTab = canEdit ? tab : 'preview';

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="label">Opis (Markdown)</label>
        {canEdit && (
          <div className="flex gap-1 text-xs">
            <button
              type="button"
              onClick={() => setTab('write')}
              className={`px-2.5 py-0.5 rounded font-medium transition-colors ${activeTab === 'write' ? 'bg-blue-100 text-blue-700 font-bold' : 'text-slate-500 hover:bg-slate-100'}`}
            >
              Edytuj
            </button>
            <button
              type="button"
              onClick={() => setTab('preview')}
              className={`px-2.5 py-0.5 rounded font-medium transition-colors ${activeTab === 'preview' ? 'bg-blue-100 text-blue-700 font-bold' : 'text-slate-500 hover:bg-slate-100'}`}
            >
              Podgląd
            </button>
          </div>
        )}
      </div>

      {activeTab === 'preview' ? (
        <div
          className={`p-3 bg-slate-50 rounded-lg border border-slate-200 min-h-[90px] text-sm text-slate-700 [&_h1]:text-lg [&_h1]:font-black [&_h1]:mb-2 [&_h2]:text-base [&_h2]:font-black [&_h2]:mb-1 [&_h3]:font-bold [&_h3]:mb-1 [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mb-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:mb-2 [&_li]:mb-0.5 [&_code]:bg-slate-200 [&_code]:px-1 [&_code]:rounded [&_code]:text-xs [&_pre]:bg-slate-900 [&_pre]:text-slate-100 [&_pre]:p-2 [&_pre]:rounded [&_pre]:overflow-x-auto [&_pre]:text-xs [&_pre]:mb-2 [&_a]:text-blue-600 [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_blockquote]:italic [&_table]:border-collapse [&_th]:border [&_th]:border-slate-300 [&_th]:px-2 [&_th]:py-1 [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1 ${canEdit ? 'cursor-pointer' : ''}`}
          onClick={() => canEdit && setTab('write')}
          title={canEdit ? 'Kliknij, aby edytować' : undefined}
        >
          {value.trim() ? (
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{value}</ReactMarkdown>
          ) : (
            <span className="text-slate-400 italic">Brak opisu</span>
          )}
        </div>
      ) : (
        <textarea
          className="input min-h-[90px] font-mono text-xs"
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="Opis w Markdown: **pogrubienie**, *kursywa*, - lista, ```kod```, [link](url)..."
        />
      )}
    </div>
  );
}
