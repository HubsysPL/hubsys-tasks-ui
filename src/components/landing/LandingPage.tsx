import { useEffect, useState } from 'react';
import { AuthProvidersConfig } from '../../types';
import {
  DOCS_BASE,
  GITHUB_RELEASE,
  GITHUB_REPO,
  LANDING_COPY,
  LandingLocale,
  STATUS_URL,
} from './landingContent';
import { LandingHeroPreview } from './LandingHeroPreview';
import { LandingQuickstart } from './LandingQuickstart';
import { LandingOpenCore } from './LandingOpenCore';

interface Props {
  authConfig: AuthProvidersConfig | null;
  onLogin: (redirectUrl?: string) => void;
  onOpenApiKeyLogin: () => void;
}

const LOCALE_STORAGE_KEY = 'hubsys_tasks_landing_lang';

function detectInitialLocale(): LandingLocale {
  if (typeof window === 'undefined') return 'pl';
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'pl' || saved === 'en') return saved;
    if (navigator.language?.toLowerCase().startsWith('en')) return 'en';
  } catch {}
  return 'pl';
}

export default function LandingPage({ authConfig, onLogin, onOpenApiKeyLogin }: Props) {
  const [locale, setLocale] = useState<LandingLocale>(detectInitialLocale);
  const copy = LANDING_COPY[locale];

  useEffect(() => {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {}
  }, [locale]);

  const primaryProvider = authConfig?.providers?.[0];
  const handlePrimaryLogin = () => {
    if (primaryProvider?.redirect_url) {
      onLogin(primaryProvider.redirect_url);
    } else {
      onOpenApiKeyLogin();
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-md border-b border-slate-800/80 text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-white/95 border border-slate-700 flex items-center justify-center overflow-hidden shadow-xs">
              <img src="/hubsys-logo.svg" alt="Hubsys Tasks" className="w-7 h-7 object-contain" />
            </div>
            <div>
              <span className="font-black tracking-tight text-base text-white block leading-none">
                Hubsys Tasks
              </span>
              <span className="text-[10px] font-bold uppercase tracking-widest text-hubsys-gold">
                Open-Core v2
              </span>
            </div>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-xs font-bold text-slate-300">
            <a href="#features" className="hover:text-white transition">{copy.nav.features}</a>
            <a href="#workflow" className="hover:text-white transition">{copy.nav.workflow}</a>
            <a href="#quickstart" className="hover:text-white transition">{copy.nav.quickstart}</a>
            <a href="#pricing" className="hover:text-white transition">{copy.nav.pricing}</a>
            <a
              href={`${DOCS_BASE}/introduction`}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-hubsys-gold transition"
            >
              {copy.nav.docs} ↗
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* PL / EN Language Switcher */}
            <div
              className="inline-flex rounded-xl bg-slate-900 border border-slate-700 p-0.5 text-[11px] font-black"
              role="group"
              aria-label="Language switcher"
            >
              <button
                type="button"
                onClick={() => setLocale('pl')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  locale === 'pl' ? 'bg-hubsys-gold text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                PL
              </button>
              <button
                type="button"
                onClick={() => setLocale('en')}
                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                  locale === 'en' ? 'bg-hubsys-gold text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                EN
              </button>
            </div>

            <a
              href={GITHUB_REPO}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 transition"
            >
              {copy.nav.github}
            </a>

            <button
              type="button"
              onClick={handlePrimaryLogin}
              className="btn-primary !py-2 !px-4 !text-xs shadow-sm cursor-pointer"
            >
              {copy.nav.signIn}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        id="top"
        className="relative overflow-hidden bg-gradient-to-b from-slate-950 via-blue-950/95 to-slate-950 text-white pt-16 pb-20 sm:pt-24 sm:pb-24"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-bold text-hubsys-gold mb-6">
            <span>✨</span>
            <span>{copy.hero.badge}</span>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white max-w-4xl mx-auto leading-[1.08]">
            {copy.hero.title}{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-300 via-sky-200 to-hubsys-gold">
              {copy.hero.titleHighlight}
            </span>
          </h1>

          <p className="mt-6 text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
            {copy.hero.subtitle}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={handlePrimaryLogin}
              className="btn-gold !px-6 !py-3.5 !text-sm shadow-xl shadow-amber-950/30 cursor-pointer"
            >
              𝕳 {copy.hero.primaryCta}
            </button>
            <a
              href="#quickstart"
              className="btn bg-white/10 hover:bg-white/20 text-white border border-white/20 !px-6 !py-3.5 !text-sm"
            >
              🐳 {copy.hero.secondaryCta}
            </a>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={onOpenApiKeyLogin}
              className="text-xs font-semibold text-slate-400 hover:text-white underline underline-offset-4 transition cursor-pointer"
            >
              {copy.hero.apiKeyLink}
            </button>
          </div>

          <p className="mt-8 text-[11px] sm:text-xs font-semibold text-slate-400 tracking-wide">
            {copy.hero.trustLine}
          </p>

          <div className="mt-12 max-w-5xl mx-auto">
            <LandingHeroPreview locale={locale} copy={copy.hero} />
          </div>
        </div>
      </section>

      {/* Core Features */}
      <section id="features" className="py-20 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-block text-[11px] font-black uppercase tracking-widest text-hubsys-action mb-2">
              {copy.features.eyebrow}
            </span>
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900">
              {copy.features.title}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600">
              {copy.features.subtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {copy.features.items.map((item) => (
              <div
                key={item.title}
                className="card p-6 sm:p-7 hover:border-blue-300 hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-2xl">
                      {item.icon}
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-blue-50 text-blue-800 border border-blue-200">
                      {item.tag}
                    </span>
                  </div>
                  <h3 className="text-lg font-black text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.description}</p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100">
                  <a
                    href={item.docUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold text-hubsys-action hover:underline"
                  >
                    {item.docLabel}
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Human + AI Agent Workflow */}
      <section id="workflow" className="py-20 bg-slate-50 border-t border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-block text-[11px] font-black uppercase tracking-widest text-hubsys-action mb-2">
              {copy.workflow.eyebrow}
            </span>
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900">
              {copy.workflow.title}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600">
              {copy.workflow.subtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {copy.workflow.steps.map((s) => (
              <div key={s.step} className="card p-6 flex flex-col justify-between bg-white">
                <div>
                  <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-900 text-hubsys-gold font-mono text-xs font-black">
                    {s.step}
                  </span>
                  <h3 className="mt-4 text-base font-black text-slate-900">{s.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{s.description}</p>
                </div>
                <pre className="mt-5 p-3.5 rounded-xl bg-slate-950 text-emerald-300 font-mono text-[11px] leading-relaxed overflow-x-auto">
                  <code>{s.snippet}</code>
                </pre>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quickstart */}
      <LandingQuickstart copy={copy.quickstart} />

      {/* Open-Core & Early Access */}
      <LandingOpenCore copy={copy.pricing} onCloudLogin={handlePrimaryLogin} />

      {/* Central Docs Portal Banner (docs.hubsys.pl) */}
      <section className="py-20 bg-white border-t border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="rounded-3xl bg-slate-900 text-white p-7 sm:p-10 border border-slate-800 shadow-xl">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
              <div className="max-w-2xl">
                <span className="inline-block text-[11px] font-black uppercase tracking-widest text-hubsys-gold mb-2">
                  {copy.docsBanner.eyebrow}
                </span>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                  {copy.docsBanner.title}
                </h2>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                  {copy.docsBanner.subtitle}
                </p>
              </div>
              <a
                href={`${DOCS_BASE}/introduction`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-gold !px-5 !py-3 shrink-0"
              >
                📚 {copy.docsBanner.cta}
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {copy.docsBanner.links.map((item) => (
                <a
                  key={item.url}
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block p-4 rounded-2xl bg-slate-950/80 hover:bg-slate-800/90 border border-slate-800 hover:border-hubsys-gold/50 transition"
                >
                  <div className="text-sm font-black text-white">{item.title}</div>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">{item.desc}</p>
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-950 text-slate-400 border-t border-slate-800 py-12 text-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2 text-white font-black text-base">
              <img src="/hubsys-logo.svg" alt="Hubsys Tasks" className="w-6 h-6 object-contain" />
              <span>Hubsys Tasks</span>
            </div>
            <p className="mt-2.5 max-w-md text-slate-400 leading-relaxed">
              {copy.footer.tagline}
            </p>
          </div>

          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-300 mb-3">
              {copy.footer.docs}
            </p>
            <ul className="space-y-2">
              <li>
                <a href={`${DOCS_BASE}/introduction`} target="_blank" rel="noopener noreferrer" className="hover:text-white transition">
                  docs.hubsys.pl/tasks
                </a>
              </li>
              <li>
                <a href={`${DOCS_BASE}/quickstart-selfhosted`} target="_blank" rel="noopener noreferrer" className="hover:text-white transition">
                  Docker Compose
                </a>
              </li>
              <li>
                <a href={`${DOCS_BASE}/cli-and-mcp`} target="_blank" rel="noopener noreferrer" className="hover:text-white transition">
                  CLI &amp; MCP
                </a>
              </li>
              <li>
                <a href={`${DOCS_BASE}/rest-api-v2`} target="_blank" rel="noopener noreferrer" className="hover:text-white transition">
                  REST API v2
                </a>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-300 mb-3">
              {copy.footer.resources}
            </p>
            <ul className="space-y-2">
              <li>
                <a href={GITHUB_REPO} target="_blank" rel="noopener noreferrer" className="hover:text-white transition">
                  GitHub Repository
                </a>
              </li>
              <li>
                <a href={GITHUB_RELEASE} target="_blank" rel="noopener noreferrer" className="hover:text-white transition">
                  Release v2.0.0
                </a>
              </li>
              <li>
                <a href={STATUS_URL} target="_blank" rel="noopener noreferrer" className="hover:text-white transition">
                  status.hubsys.pl
                </a>
              </li>
              <li>
                <a href={`${GITHUB_REPO}/blob/main/LICENSE`} target="_blank" rel="noopener noreferrer" className="hover:text-white transition">
                  {copy.footer.license}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-4 sm:px-6 mt-10 pt-6 border-t border-slate-900 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span>© 2026 {copy.footer.copyright} · Hubsys Tasks v2.0.0</span>
          <span>{copy.footer.license}</span>
        </div>
      </footer>
    </div>
  );
}
