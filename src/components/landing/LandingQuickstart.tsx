import { useState } from 'react';
import { LandingCopy, QuickstartTab } from './landingContent';

interface Props {
  copy: LandingCopy['quickstart'];
}

export function LandingQuickstart({ copy }: Props) {
  const [activeId, setActiveId] = useState<QuickstartTab['id']>('docker');
  const [copied, setCopied] = useState(false);

  const activeTab = copy.tabs.find((t) => t.id === activeId) ?? copy.tabs[0];

  function handleCopy() {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(activeTab.code).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }).catch(() => {});
    }
  }

  return (
    <section id="quickstart" className="py-20 bg-slate-950 text-white border-y border-slate-800/80">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="inline-block text-[11px] font-black uppercase tracking-widest text-hubsys-gold mb-2">
            {copy.eyebrow}
          </span>
          <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
            {copy.title}
          </h2>
          <p className="mt-3 text-sm sm:text-base text-slate-400">
            {copy.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-2 mb-5">
          {copy.tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveId(tab.id);
                setCopied(false);
              }}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer border ${
                activeTab.id === tab.id
                  ? 'bg-hubsys-action text-white border-blue-500 shadow-lg shadow-blue-950/50'
                  : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="rounded-3xl border border-slate-800 bg-slate-900/90 overflow-hidden shadow-2xl">
          <div className="flex items-center justify-between px-4 sm:px-5 py-3 bg-slate-900 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
              </div>
              <span className="text-xs font-mono font-semibold text-amber-300">{activeTab.filename}</span>
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 transition cursor-pointer"
            >
              {copied ? `✓ ${copy.copied}` : copy.copy}
            </button>
          </div>

          <pre className="p-5 sm:p-6 overflow-x-auto font-mono text-xs sm:text-sm leading-relaxed text-emerald-300">
            <code>{activeTab.code}</code>
          </pre>

          <div className="px-5 py-3 bg-slate-950/70 border-t border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-400 font-mono">ghcr.io/hubsyspl/hubsys-tasks:2.0.0</span>
            <a
              href={activeTab.docUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-hubsys-gold hover:underline"
            >
              {activeTab.docLabel}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
