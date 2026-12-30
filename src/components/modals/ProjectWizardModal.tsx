import { useEffect, useMemo, useState } from 'react';
import { Project, ProjectStatus, getColorClasses } from '../../types';

export interface ProjectWizardModalProps {
  projects: Project[];
  onCreate: (data: Parameters<typeof import('../../api').api.createProject>[0]) => Promise<unknown>;
  onCreated?: (project: Project | unknown) => void;
  onClose: () => void;
}

type WizardStep = 1 | 2 | 3;

interface WizardFormState {
  name: string;
  slug: string;
  prefix: string;
  description: string;
  color: string;
  parent_slug: string;
  logo_url: string;
  status: Extract<ProjectStatus, 'active' | 'planning'>;
  sprint_deadline: string;
  repository_url: string;
  website: string;
  matrix_room_id: string;
  contact_email: string;
}

const COLOR_OPTIONS = [
  { value: 'blue',    label: 'Niebieski', dot: 'bg-blue-500' },
  { value: 'emerald', label: 'Szmaragd',  dot: 'bg-emerald-500' },
  { value: 'amber',   label: 'Bursztyn',  dot: 'bg-amber-500' },
  { value: 'violet',  label: 'Fiolet',    dot: 'bg-violet-500' },
  { value: 'rose',    label: 'Różowy',    dot: 'bg-rose-500' },
  { value: 'cyan',    label: 'Cyjan',     dot: 'bg-cyan-500' },
  { value: 'indigo',  label: 'Indygo',    dot: 'bg-indigo-500' },
  { value: 'teal',    label: 'Morski',    dot: 'bg-teal-500' },
  { value: 'slate',   label: 'Grafit',    dot: 'bg-slate-500' },
] as const;

const STEPS: Array<{ step: WizardStep; title: string; subtitle: string }> = [
  { step: 1, title: 'Tożsamość i wygląd', subtitle: 'Podstawy' },
  { step: 2, title: 'Harmonogram i zasoby', subtitle: 'Opcjonalne' },
  { step: 3, title: 'Powiadomienia i podsumowanie', subtitle: 'Integracje' },
];

const POLISH_CHAR_MAP: Record<string, string> = {
  ą: 'a',
  ć: 'c',
  ę: 'e',
  ł: 'l',
  ń: 'n',
  ó: 'o',
  ś: 's',
  ź: 'z',
  ż: 'z',
};

function transliteratePolish(input: string): string {
  return input
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, ch => POLISH_CHAR_MAP[ch] ?? ch)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function generateSlug(name: string): string {
  return transliteratePolish(name)
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/-{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '');
}

function sanitizeSlugInput(value: string): string {
  return transliteratePolish(value)
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '');
}

function generatePrefix(name: string, slug: string): string {
  const cleanName = transliteratePolish(name);
  const words = cleanName
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  if (words.length >= 3) {
    return (words[0][0] + words[1][0] + words[2][0]).toUpperCase();
  }
  if (words.length === 2) {
    const combined =
      words[1].length >= 2
        ? words[0][0] + words[1].slice(0, 2)
        : words[0].slice(0, 2) + words[1][0];
    return combined.slice(0, 3).toUpperCase();
  }
  if (words.length === 1) {
    return words[0].slice(0, 3).toUpperCase();
  }

  return slug.replace(/[^a-z0-9]/g, '').slice(0, 3).toUpperCase();
}

function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatDeadlinePreview(value: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('pl-PL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const SLUG_REGEX = /^[a-z0-9][a-z0-9_-]*$/;

export function ProjectWizardModal({
  projects,
  onCreate,
  onCreated,
  onClose,
}: ProjectWizardModalProps) {
  const [step, setStep] = useState<WizardStep>(1);
  const [slugTouched, setSlugTouched] = useState(false);
  const [prefixTouched, setPrefixTouched] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState<WizardFormState>({
    name: '',
    slug: '',
    prefix: '',
    description: '',
    color: 'blue',
    parent_slug: '',
    logo_url: '',
    status: 'active',
    sprint_deadline: '',
    repository_url: '',
    website: '',
    matrix_room_id: '',
    contact_email: '',
  });

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !submitting) {
        e.stopPropagation();
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, submitting]);

  const existingSlugs = useMemo(
    () => new Set(projects.map(p => p.slug.toLowerCase())),
    [projects],
  );

  const activeParentCandidates = useMemo(
    () => projects.filter(p => p.is_active && p.status !== 'archived'),
    [projects],
  );

  const trimmedName = form.name.trim();
  const trimmedSlug = form.slug.trim();
  const isDuplicateSlug = trimmedSlug.length > 0 && existingSlugs.has(trimmedSlug.toLowerCase());
  const isSlugFormatInvalid = trimmedSlug.length > 0 && !SLUG_REGEX.test(trimmedSlug);
  const step1Valid =
    trimmedName.length > 0 &&
    trimmedSlug.length > 0 &&
    !isDuplicateSlug &&
    !isSlugFormatInvalid;

  const previewPrefix = (form.prefix.trim() || generatePrefix(form.name, trimmedSlug) || 'PRJ')
    .toUpperCase()
    .slice(0, 3);
  const previewColor = getColorClasses(form.color);
  const validLogoUrl = isValidHttpUrl(form.logo_url);
  const selectedParent = useMemo(
    () => activeParentCandidates.find(p => p.slug === form.parent_slug) ?? null,
    [activeParentCandidates, form.parent_slug],
  );

  function handleNameChange(nextName: string) {
    setForm(prev => {
      const nextSlug = slugTouched ? prev.slug : generateSlug(nextName);
      const nextPrefix = prefixTouched ? prev.prefix : generatePrefix(nextName, nextSlug);
      return {
        ...prev,
        name: nextName,
        slug: nextSlug,
        prefix: nextPrefix,
      };
    });
  }

  function handleSlugChange(rawValue: string) {
    const cleaned = sanitizeSlugInput(rawValue);
    setSlugTouched(true);
    setForm(prev => ({
      ...prev,
      slug: cleaned,
      prefix: prefixTouched ? prev.prefix : generatePrefix(prev.name, cleaned),
    }));
  }

  function handlePrefixChange(rawValue: string) {
    const cleaned = rawValue.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
    setPrefixTouched(true);
    setForm(prev => ({ ...prev, prefix: cleaned }));
  }

  function handleLogoUrlChange(nextUrl: string) {
    setLogoError(false);
    setForm(prev => ({ ...prev, logo_url: nextUrl }));
  }

  function canNavigateTo(target: WizardStep): boolean {
    if (submitting) return false;
    if (target === 1) return true;
    return step1Valid;
  }

  function goToStep(target: WizardStep) {
    if (!canNavigateTo(target)) return;
    setError(null);
    setStep(target);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (step === 1) {
      if (step1Valid) {
        setError(null);
        setStep(2);
      }
      return;
    }
    if (step === 2) {
      setError(null);
      setStep(3);
      return;
    }
    if (!step1Valid || submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      const resolvedPrefix = (
        form.prefix.trim() ||
        generatePrefix(trimmedName, trimmedSlug) ||
        trimmedSlug.slice(0, 3)
      )
        .toUpperCase()
        .slice(0, 3);

      const created = await onCreate({
        slug: trimmedSlug,
        name: trimmedName,
        prefix: resolvedPrefix,
        description: form.description.trim() || undefined,
        color: form.color || 'blue',
        is_active: true,
        status: form.status,
        logo_url: form.logo_url.trim() || undefined,
        repository_url: form.repository_url.trim() || undefined,
        website: form.website.trim() || undefined,
        contact_email: form.contact_email.trim() || undefined,
        matrix_room_id: form.matrix_room_id.trim() || undefined,
        parent_slug: form.parent_slug || null,
        sprint_deadline: form.sprint_deadline || null,
      });

      onCreated?.(created);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Nie udało się utworzyć projektu.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={e => {
        e.stopPropagation();
        if (!submitting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-wizard-title"
        className="card w-full max-w-2xl max-h-[92vh] overflow-hidden flex flex-col shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Nagłówek + Stepper */}
        <div className="px-6 pt-5 pb-4 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-start justify-between gap-4 mb-4">
            <div>
              <h2 id="project-wizard-title" className="text-lg font-black text-slate-900">
                Nowy projekt
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Skonfiguruj podstawy projektu w 3 prostych krokach.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              aria-label="Zamknij kreator"
              className="btn-ghost !p-1.5 !rounded-lg text-slate-500 hover:text-slate-900"
            >
              ✕
            </button>
          </div>

          <nav aria-label="Kroki tworzenia projektu" className="grid grid-cols-3 gap-2">
            {STEPS.map(item => {
              const isCurrent = step === item.step;
              const isCompleted = step > item.step && step1Valid;
              const clickable = canNavigateTo(item.step);
              return (
                <button
                  key={item.step}
                  type="button"
                  disabled={!clickable}
                  onClick={() => goToStep(item.step)}
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all ${
                    isCurrent
                      ? 'bg-white border-hubsys-action shadow-sm ring-1 ring-hubsys-action/20'
                      : isCompleted
                        ? 'bg-emerald-50/60 border-emerald-200 hover:bg-emerald-50'
                        : clickable
                          ? 'bg-white/70 border-slate-200 hover:bg-white'
                          : 'bg-slate-100/70 border-slate-200/70 opacity-60 cursor-not-allowed'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-black flex items-center justify-center shrink-0 ${
                      isCurrent
                        ? 'bg-hubsys-action text-white'
                        : isCompleted
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {isCompleted ? '✓' : item.step}
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-bold truncate ${
                        isCurrent ? 'text-slate-900' : 'text-slate-700'
                      }`}
                    >
                      {item.title}
                    </div>
                    <div className="text-[10px] font-semibold text-slate-500 truncate">
                      {item.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Treść formularza */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="p-6 overflow-y-auto flex-1 space-y-5">
            {error && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2"
              >
                <span className="shrink-0">⚠</span>
                <span>{error}</span>
              </div>
            )}

            {/* KROK 1: Tożsamość i wygląd */}
            {step === 1 && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="wizard-name" className="label block mb-1.5">
                      Nazwa projektu <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="wizard-name"
                      type="text"
                      value={form.name}
                      onChange={e => handleNameChange(e.target.value)}
                      className="input"
                      placeholder="np. Portal Państwowy"
                      autoFocus
                      required
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="wizard-slug" className="label">
                        Slug <span className="text-rose-600">*</span>
                      </label>
                      {slugTouched && (
                        <button
                          type="button"
                          onClick={() => {
                            setSlugTouched(false);
                            setForm(prev => {
                              const autoSlug = generateSlug(prev.name);
                              return {
                                ...prev,
                                slug: autoSlug,
                                prefix: prefixTouched
                                  ? prev.prefix
                                  : generatePrefix(prev.name, autoSlug),
                              };
                            });
                          }}
                          className="text-[10px] font-bold text-blue-700 hover:underline"
                        >
                          Generuj automatycznie
                        </button>
                      )}
                    </div>
                    <input
                      id="wizard-slug"
                      type="text"
                      value={form.slug}
                      onChange={e => handleSlugChange(e.target.value)}
                      className={`input font-mono ${
                        isDuplicateSlug || isSlugFormatInvalid
                          ? 'border-rose-400 focus:border-rose-600 focus:ring-rose-500/20'
                          : ''
                      }`}
                      placeholder="np. portal-panstwowy"
                      required
                    />
                    {isDuplicateSlug ? (
                      <p className="text-[11px] font-semibold text-rose-600 mt-1">
                        ⚠ Projekt o slugu <span className="font-mono">{trimmedSlug}</span> już istnieje. Wybierz unikalny identyfikator.
                      </p>
                    ) : isSlugFormatInvalid ? (
                      <p className="text-[11px] font-semibold text-rose-600 mt-1">
                        ⚠ Slug musi zaczynać się od litery lub cyfry i zawierać tylko znaki <span className="font-mono">a-z, 0-9, -, _</span>.
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500 mt-1">
                        Identyfikator URL i API (małe litery, cyfry, myślniki).
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="wizard-prefix" className="label">
                        Prefix ID (max 3 znaki)
                      </label>
                      {prefixTouched && (
                        <button
                          type="button"
                          onClick={() => {
                            setPrefixTouched(false);
                            setForm(prev => ({
                              ...prev,
                              prefix: generatePrefix(prev.name, prev.slug),
                            }));
                          }}
                          className="text-[10px] font-bold text-blue-700 hover:underline"
                        >
                          Auto
                        </button>
                      )}
                    </div>
                    <input
                      id="wizard-prefix"
                      type="text"
                      value={form.prefix}
                      onChange={e => handlePrefixChange(e.target.value)}
                      maxLength={3}
                      className="input font-mono uppercase tracking-wider"
                      placeholder="HUB"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Klucz zadań w projekcie, np. <span className="font-mono font-bold text-slate-700">{previewPrefix}-1</span>.
                    </p>
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="wizard-description" className="label block mb-1.5">
                      Krótki opis
                    </label>
                    <textarea
                      id="wizard-description"
                      value={form.description}
                      onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                      rows={2}
                      className="input resize-none"
                      placeholder="Czego dotyczy projekt, jakie są jego główne cele? (opcjonalnie)"
                    />
                  </div>
                </div>

                {/* Paleta kolorów */}
                <div>
                  <span className="label block mb-2">Kolor projektu</span>
                  <div className="grid grid-cols-3 sm:grid-cols-9 gap-2">
                    {COLOR_OPTIONS.map(c => {
                      const active = form.color === c.value;
                      return (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() => setForm(prev => ({ ...prev, color: c.value }))}
                          title={c.label}
                          aria-pressed={active}
                          className={`flex flex-col items-center justify-center gap-1.5 py-2 px-1.5 rounded-xl border transition-all ${
                            active
                              ? 'border-slate-900 bg-slate-50 shadow-sm ring-1 ring-slate-900/15'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-full ${c.dot} flex items-center justify-center text-white text-[11px] font-black shadow-inner`}
                          >
                            {active ? '✓' : ''}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-600 truncate max-w-full">
                            {c.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Projekt nadrzędny + Logo URL */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="wizard-parent" className="label block mb-1.5">
                      Projekt nadrzędny
                    </label>
                    <select
                      id="wizard-parent"
                      value={form.parent_slug}
                      onChange={e => setForm(prev => ({ ...prev, parent_slug: e.target.value }))}
                      className="input"
                    >
                      <option value="">— Brak (projekt główny) —</option>
                      {activeParentCandidates.map(p => (
                        <option key={p.slug} value={p.slug}>
                          {p.prefix} · {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="wizard-logo" className="label block mb-1.5">
                      Logo URL (opcjonalne)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="wizard-logo"
                        type="url"
                        value={form.logo_url}
                        onChange={e => handleLogoUrlChange(e.target.value)}
                        className="input"
                        placeholder="https://example.com/logo.png"
                      />
                      {validLogoUrl && (
                        <div className="w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                          {logoError ? (
                            <span
                              title="Nie udało się załadować podglądu logo"
                              className="text-rose-500 text-xs font-bold"
                            >
                              !
                            </span>
                          ) : (
                            <img
                              src={form.logo_url.trim()}
                              alt="Podgląd logo"
                              onError={() => setLogoError(true)}
                              className="w-full h-full object-contain p-1"
                            />
                          )}
                        </div>
                      )}
                    </div>
                    {validLogoUrl && logoError && (
                      <p className="text-[11px] text-amber-700 mt-1">
                        Nie udało się wczytać obrazka podglądu — sprawdź poprawność adresu URL.
                      </p>
                    )}
                  </div>
                </div>

                {/* Podgląd na żywo */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Podgląd na żywo
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      /{trimmedSlug || 'slug-projektu'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-3 flex-wrap bg-white rounded-xl border border-slate-200/90 px-3.5 py-2.5 shadow-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {validLogoUrl && !logoError ? (
                        <img
                          src={form.logo_url.trim()}
                          alt=""
                          className="w-7 h-7 rounded-lg object-contain border border-slate-200 bg-white p-0.5 shrink-0"
                        />
                      ) : (
                        <span className={`w-3 h-3 rounded-full shrink-0 ${previewColor.dot}`} />
                      )}
                      <span className={`badge border shrink-0 font-mono ${previewColor.pill}`}>
                        {previewPrefix}
                      </span>
                      <span className="font-bold text-sm text-slate-900 truncate">
                        {trimmedName || 'Nazwa Twojego projektu'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {selectedParent && (
                        <span className="badge bg-slate-100 text-slate-600 border border-slate-200">
                          ↳ {selectedParent.prefix}
                        </span>
                      )}
                      <span className="badge bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                        {previewPrefix}-1
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* KROK 2: Harmonogram i zasoby */}
            {step === 2 && (
              <>
                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-900 flex items-center gap-2.5">
                  <span className="text-base leading-none">ℹ</span>
                  <span>
                    Wszystkie pola w tym kroku są <strong>opcjonalne</strong> — możesz od razu przejść dalej i uzupełnić je później w edycji projektu.
                  </span>
                </div>

                <div>
                  <span className="label block mb-2">Status startowy</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, status: 'active' }))}
                      className={`p-3.5 rounded-xl border text-left transition-all ${
                        form.status === 'active'
                          ? 'bg-emerald-50/70 border-emerald-400 ring-1 ring-emerald-400/40'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                          Aktywny
                        </span>
                        {form.status === 'active' && (
                          <span className="badge bg-emerald-100 text-emerald-700">Domyślny</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5">
                        Projekt od razu gotowy do realizacji zadań na tablicy Kanban.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, status: 'planning' }))}
                      className={`p-3.5 rounded-xl border text-left transition-all ${
                        form.status === 'planning'
                          ? 'bg-amber-50/70 border-amber-400 ring-1 ring-amber-400/40'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                          Planowanie
                        </span>
                        {form.status === 'planning' && (
                          <span className="badge bg-amber-100 text-amber-700">Wybrany</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-1.5">
                        Faza przygotowawcza — zbieranie backlogu, estymacji i założeń.
                      </p>
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="wizard-deadline" className="label">
                      Deadline pierwszego sprintu / projektu
                    </label>
                    {form.sprint_deadline && (
                      <button
                        type="button"
                        onClick={() => setForm(prev => ({ ...prev, sprint_deadline: '' }))}
                        className="text-[11px] font-bold text-slate-500 hover:text-rose-600"
                      >
                        Wyczyść
                      </button>
                    )}
                  </div>
                  <input
                    id="wizard-deadline"
                    type="datetime-local"
                    value={form.sprint_deadline}
                    onChange={e => setForm(prev => ({ ...prev, sprint_deadline: e.target.value }))}
                    className="input"
                  />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Używany na pasku postępu sprintu i w przypomnieniach zespołu.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="wizard-repo" className="label block mb-1.5">
                      Repozytorium kodu
                    </label>
                    <input
                      id="wizard-repo"
                      type="url"
                      value={form.repository_url}
                      onChange={e => setForm(prev => ({ ...prev, repository_url: e.target.value }))}
                      className="input"
                      placeholder="https://github.com/..."
                    />
                  </div>

                  <div>
                    <label htmlFor="wizard-website" className="label block mb-1.5">
                      Strona WWW
                    </label>
                    <input
                      id="wizard-website"
                      type="url"
                      value={form.website}
                      onChange={e => setForm(prev => ({ ...prev, website: e.target.value }))}
                      className="input"
                      placeholder="https://..."
                    />
                  </div>
                </div>
              </>
            )}

            {/* KROK 3: Powiadomienia i integracje + Podsumowanie */}
            {step === 3 && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label htmlFor="wizard-flow-room" className="label block mb-1.5">
                      Pokój Hubsys Flow
                    </label>
                    <input
                      id="wizard-flow-room"
                      type="text"
                      value={form.matrix_room_id}
                      onChange={e => setForm(prev => ({ ...prev, matrix_room_id: e.target.value }))}
                      className="input font-mono"
                      placeholder="ID konwersacji grupowej Hubsys Flow lub @odbiorca"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Opcjonalny kanał powiadomień zespołu: podaj ID konwersacji grupowej Hubsys Flow lub <span className="font-mono">@odbiorca</span>.
                    </p>
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="wizard-email" className="label block mb-1.5">
                      Email kontaktowy
                    </label>
                    <input
                      id="wizard-email"
                      type="email"
                      value={form.contact_email}
                      onChange={e => setForm(prev => ({ ...prev, contact_email: e.target.value }))}
                      className="input"
                      placeholder="zespol@hubsys.pl"
                    />
                  </div>
                </div>

                {/* Karta informacyjna Integracje projektu */}
                <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-blue-50/40 p-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                      Integracje projektu
                    </h3>
                    <span className="badge bg-blue-100 text-blue-700 border border-blue-200">
                      Dostępne po utworzeniu
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mb-3">
                    Po zapisaniu projektu będziesz mógł podpiąć zaawansowane integracje i automatyzacje bezpośrednio w jego ustawieniach.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      Bug Tracker
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-slate-800" />
                      GitHub
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500" />
                      Webhooki
                    </span>
                  </div>
                </div>

                {/* Podsumowanie projektu */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Podsumowanie projektu
                  </div>

                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {validLogoUrl && !logoError ? (
                        <img
                          src={form.logo_url.trim()}
                          alt=""
                          className="w-8 h-8 rounded-lg object-contain border border-slate-200 bg-white p-0.5 shrink-0"
                        />
                      ) : (
                        <span className={`w-3.5 h-3.5 rounded-full shrink-0 ${previewColor.dot}`} />
                      )}
                      <span className={`badge border font-mono shrink-0 ${previewColor.pill}`}>
                        {previewPrefix}
                      </span>
                      <span className="font-black text-base text-slate-900 truncate">
                        {trimmedName}
                      </span>
                    </div>
                    <span
                      className={`badge ${
                        form.status === 'active'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}
                    >
                      {form.status === 'active' ? 'Aktywny' : 'Planowanie'}
                    </span>
                  </div>

                  {form.description.trim() && (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {form.description.trim()}
                    </p>
                  )}

                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex items-center justify-between sm:block">
                      <dt className="text-slate-500">Slug</dt>
                      <dd className="font-mono font-bold text-slate-800">{trimmedSlug}</dd>
                    </div>
                    <div className="flex items-center justify-between sm:block">
                      <dt className="text-slate-500">Przykładowy klucz zadania</dt>
                      <dd className="font-mono font-bold text-slate-800">{previewPrefix}-1</dd>
                    </div>
                    {selectedParent && (
                      <div className="flex items-center justify-between sm:block">
                        <dt className="text-slate-500">Projekt nadrzędny</dt>
                        <dd className="font-bold text-slate-800">
                          {selectedParent.prefix} · {selectedParent.name}
                        </dd>
                      </div>
                    )}
                    {form.sprint_deadline && (
                      <div className="flex items-center justify-between sm:block">
                        <dt className="text-slate-500">Deadline sprintu</dt>
                        <dd className="font-bold text-slate-800">
                          {formatDeadlinePreview(form.sprint_deadline)}
                        </dd>
                      </div>
                    )}
                    {form.repository_url.trim() && (
                      <div className="flex items-center justify-between sm:block">
                        <dt className="text-slate-500">Repozytorium</dt>
                        <dd className="font-mono text-slate-700 truncate">{form.repository_url.trim()}</dd>
                      </div>
                    )}
                    {form.matrix_room_id.trim() && (
                      <div className="flex items-center justify-between sm:block">
                        <dt className="text-slate-500">Pokój Hubsys Flow</dt>
                        <dd className="font-mono text-slate-700 truncate">{form.matrix_room_id.trim()}</dd>
                      </div>
                    )}
                  </dl>
                </div>
              </>
            )}
          </div>

          {/* Stopka z akcjami */}
          <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
            <div>
              {step === 1 ? (
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="btn-ghost"
                >
                  Anuluj
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => goToStep((step - 1) as WizardStep)}
                  disabled={submitting}
                  className="btn-ghost"
                >
                  ← Wstecz
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {step < 3 ? (
                <button
                  type="submit"
                  disabled={!step1Valid || submitting}
                  className="btn-primary"
                >
                  Dalej →
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!step1Valid || submitting}
                  className="btn-primary"
                >
                  {submitting ? 'Tworzenie...' : 'Utwórz projekt'}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
