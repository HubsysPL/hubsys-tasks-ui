import { useState } from 'react';
import { LandingCopy, LandingLocale } from './landingContent';

interface Props {
  locale: LandingLocale;
  copy: LandingCopy['hero'];
}

export function LandingHeroPreview({ locale, copy }: Props) {
  const [tab, setTab] = useState<'board' | 'terminal'>('board');

  return (
    <div className="rounded-3xl border border-slate-700/80 bg-slate-900/90 shadow-2xl overflow-hidden backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-slate-950/90 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
          <span className="ml-2 text-[11px] font-mono text-slate-400">
            {tab === 'board' ? 'tasks.hubsys.pl · org/acme-core' : 'mcp:claude-code · REST API v2'}
          </span>
        </div>

        <div className="inline-flex rounded-xl bg-slate-900 border border-slate-800 p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setTab('board')}
            className={`px-3 py-1 rounded-lg transition cursor-pointer ${
              tab === 'board' ? 'bg-hubsys-action text-white shadow-xs' : 'text-slate-400 hover:text-white'
            }`}
          >
            {copy.previewTabBoard}
          </button>
          <button
            type="button"
            onClick={() => setTab('terminal')}
            className={`px-3 py-1 rounded-lg transition cursor-pointer ${
              tab === 'terminal' ? 'bg-hubsys-action text-white shadow-xs' : 'text-slate-400 hover:text-white'
            }`}
          >
            {copy.previewTabTerminal}
          </button>
        </div>
      </div>

      {tab === 'board' ? (
        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-3.5 text-left">
          {/* Column: TODO */}
          <div className="rounded-2xl bg-slate-950/70 border border-slate-800 p-3 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-400">
              <span>TODO</span>
              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">2</span>
            </div>
            <div className="rounded-xl bg-slate-900 border border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-blue-400">TAS-44</span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-amber-500/20 text-amber-300">HIGH</span>
              </div>
              <p className="text-xs font-bold text-slate-100 leading-snug">
                {locale === 'pl' ? 'Skonfigurować OIDC discovery (Authentik)' : 'Configure OIDC discovery (Authentik)'}
              </p>
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>#oidc #sso</span>
                <span className="w-5 h-5 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center">AK</span>
              </div>
            </div>
            <div className="rounded-xl bg-slate-900/70 border border-slate-800/80 p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-blue-400">TAS-45</span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-slate-700 text-slate-300">MEDIUM</span>
              </div>
              <p className="text-xs font-semibold text-slate-300 leading-snug">
                {locale === 'pl' ? 'Link portalu klienta RODO-safe' : 'GDPR-safe client portal share link'}
              </p>
            </div>
          </div>

          {/* Column: IN_PROGRESS */}
          <div className="rounded-2xl bg-slate-950/70 border border-blue-500/30 p-3 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-blue-400">
              <span>IN PROGRESS</span>
              <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 font-mono">1</span>
            </div>
            <div className="rounded-xl bg-slate-900 border border-blue-500/40 p-3 space-y-2 shadow-lg shadow-blue-950/40">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-hubsys-gold">TAS-42</span>
                <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-500/20 text-rose-300">CRITICAL</span>
              </div>
              <p className="text-xs font-bold text-white leading-snug">
                {locale === 'pl' ? 'Załączniki drag-and-drop na Cloudflare R2' : 'Drag-and-drop attachments on Cloudflare R2'}
              </p>
              <div className="rounded-lg bg-slate-950/90 border border-slate-800 px-2.5 py-1.5 text-[10px] font-mono text-emerald-300">
                🤖 mcp:claude-code · Pest 33/33 PASS
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                <span>📎 2 · 💬 4</span>
                <span className="text-emerald-400 font-semibold">🔔 Flow ON</span>
              </div>
            </div>
          </div>

          {/* Column: DONE */}
          <div className="rounded-2xl bg-slate-950/70 border border-emerald-500/25 p-3 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-emerald-400">
              <span>DONE</span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono">18</span>
            </div>
            <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-emerald-400">TAS-40</span>
                <span className="text-[10px] text-emerald-400 font-bold">✓ v2.0.0</span>
              </div>
              <p className="text-xs font-bold text-slate-200 leading-snug">
                {locale === 'pl' ? 'Izolacja Multi-Tenancy (X-Organization)' : 'Multi-Tenancy isolation (X-Organization)'}
              </p>
              <p className="text-[10px] text-slate-400">
                {locale === 'pl' ? 'Zweryfikowane testami izolacji Pest 4' : 'Verified by Pest 4 cross-tenant suite'}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="p-5 font-mono text-xs sm:text-[13px] leading-relaxed text-left bg-slate-950/90 space-y-2 overflow-x-auto">
          <p className="text-slate-400"># 1. Load active workspace context over MCP / CLI</p>
          <p className="text-emerald-300">$ tasks context</p>
          <p className="text-slate-300 pl-3">
            Backend: REST API v2 (https://tasks.hubsys.pl) · Org: acme-core
          </p>
          <p className="text-amber-300 pl-3">
            IN_PROGRESS (1): TAS-42 • Drag-and-drop attachments on Cloudflare R2
          </p>
          <p className="text-slate-400 pt-2"># 2. Log verification result &amp; close task</p>
          <p className="text-emerald-300">
            $ tasks done TAS-42 &quot;R2 S3 upload/download verified in production&quot;
          </p>
          <p className="text-sky-300 pl-3">
            ✓ TAS-42 → DONE · Audit log saved · Hubsys Flow notification queued
          </p>
        </div>
      )}
    </div>
  );
}
