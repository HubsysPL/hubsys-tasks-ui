import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Props {
  value: string;
  canEdit: boolean;
  onChange: (value: string) => void;
}

interface DescriptionTemplate {
  id: 'bug' | 'feature' | 'checklist';
  label: string;
  icon: string;
  content: string;
}

const TEMPLATES: DescriptionTemplate[] = [
  {
    id: 'bug',
    label: 'Bug',
    icon: '🐞',
    content: [
      '## Problem',
      'Krótki opis błędu.',
      '',
      '## Kroki reprodukcji',
      '1. ',
      '2. ',
      '',
      '## Oczekiwane vs aktualne zachowanie',
      '- **Oczekiwane:** ',
      '- **Aktualne:** ',
    ].join('\n'),
  },
  {
    id: 'feature',
    label: 'Feature',
    icon: '✨',
    content: [
      '## Cel',
      'Co chcemy osiągnąć i dla kogo?',
      '',
      '## Zakres zmian',
      '- [ ] ',
      '- [ ] ',
      '',
      '## Kryteria akceptacji',
      '- [ ] ',
    ].join('\n'),
  },
  {
    id: 'checklist',
    label: 'Checklista',
    icon: '☑️',
    content: [
      '## Lista kontrolna',
      '- [ ] Analiza i projekt',
      '- [ ] Implementacja',
      '- [ ] Testy i weryfikacja',
      '- [ ] Dokumentacja / wdrożenie',
    ].join('\n'),
  },
];

export function TaskDescriptionField({ value, canEdit, onChange }: Props) {
  const [tab, setTab] = useState<'write' | 'preview'>(canEdit ? 'write' : 'preview');
  const [pendingTemplate, setPendingTemplate] = useState<DescriptionTemplate | null>(null);
  const activeTab = canEdit ? tab : 'preview';

  function handleTemplateClick(template: DescriptionTemplate) {
    if (!value.trim()) {
      onChange(template.content);
      setTab('write');
      setPendingTemplate(null);
      return;
    }
    setPendingTemplate(template);
  }

  function applyPendingTemplate(mode: 'append' | 'replace') {
    if (!pendingTemplate) return;
    if (mode === 'replace') {
      onChange(pendingTemplate.content);
    } else {
      onChange(`${value.trimEnd()}\n\n---\n\n${pendingTemplate.content}`);
    }
    setTab('write');
    setPendingTemplate(null);
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
        <label className="label">Opis (Markdown)</label>
        {canEdit && (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1" role="group" aria-label="Szablony opisu">
              {TEMPLATES.map(tpl => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleTemplateClick(tpl)}
                  className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 border border-slate-200/80 transition-colors"
                  title={`Wstaw szablon: ${tpl.label}`}
                >
                  <span aria-hidden="true">{tpl.icon}</span> {tpl.label}
                </button>
              ))}
            </div>
            <div className="flex gap-1 text-xs border-l border-slate-200 pl-2">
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
          </div>
        )}
      </div>

      {canEdit && pendingTemplate && (
        <div className="mb-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-2 flex-wrap">
          <span className="font-semibold">
            Opis zawiera już treść. Jak wstawić szablon <strong>{pendingTemplate.label}</strong>?
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyPendingTemplate('append')}
              className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold transition-colors"
            >
              Dopisz na końcu
            </button>
            <button
              type="button"
              onClick={() => applyPendingTemplate('replace')}
              className="px-2.5 py-1 rounded-lg bg-amber-200 hover:bg-amber-300 text-amber-950 font-bold transition-colors"
            >
              Zastąp
            </button>
            <button
              type="button"
              onClick={() => setPendingTemplate(null)}
              className="px-2 py-1 rounded-lg text-slate-600 hover:bg-amber-100 font-semibold transition-colors"
            >
              Anuluj
            </button>
          </div>
        </div>
      )}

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
          className="input min-h-[110px] font-mono text-xs"
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="Opis w Markdown: **pogrubienie**, *kursywa*, - lista, ```kod```, [link](url)..."
        />
      )}
    </div>
  );
}
