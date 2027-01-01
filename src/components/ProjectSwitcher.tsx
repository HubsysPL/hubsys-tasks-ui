import { useState, useEffect, useRef, useMemo } from 'react';
import { Project, getColorClasses } from '../types';

const FAVORITES_STORAGE_KEY = 'tasks_favorite_projects';

function loadFavoriteSlugs(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage?.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

interface Props {
  projects: Project[];
  current: string; // '' = all, 'null' = backlog, otherwise slug
  onChange: (filter: string) => void;
  backlogCount: number;
  canWrite?: boolean;
  onCreateProject?: () => void;
}

export function ProjectSwitcher({
  projects,
  current,
  onChange,
  backlogCount,
  canWrite,
  onCreateProject,
}: Props) {
  const [open, setOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(loadFavoriteSlugs);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  function toggleFavorite(slug: string) {
    setFavorites(prev => {
      const next = prev.includes(slug) ? prev.filter(s => s !== slug) : [...prev, slug];
      try {
        window.localStorage?.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }

  const favoriteProjects = useMemo(() => {
    const bySlug = new Map(projects.map(p => [p.slug, p]));
    return favorites
      .map(slug => bySlug.get(slug))
      .filter((p): p is Project => Boolean(p));
  }, [projects, favorites]);

  // Build tree: root projects first, then sub-projects nested under their parent
  const rootProjects = projects.filter(p => !p.parent_slug);
  const childrenOf = (parentSlug: string) => projects.filter(p => p.parent_slug === parentSlug);

  function currentLabel(): { label: string; color: string; done: number; total: number; isFavorite: boolean } {
    if (current === 'null') {
      return { label: 'Backlog', color: 'amber', done: 0, total: backlogCount, isFavorite: false };
    }
    if (current === '') {
      const total = projects.reduce((s, p) => s + (p.task_count ?? 0), 0);
      const done = projects.reduce((s, p) => s + (p.done_count ?? 0), 0);
      return { label: 'Wszystkie projekty', color: 'slate', done, total, isFavorite: false };
    }
    const p = projects.find(x => x.slug === current);
    if (!p) return { label: 'Nieznany', color: 'slate', done: 0, total: 0, isFavorite: false };
    return {
      label: `${p.prefix} · ${p.name}`,
      color: p.color,
      done: p.done_count ?? 0,
      total: p.task_count ?? 0,
      isFavorite: favorites.includes(p.slug),
    };
  }

  const cur = currentLabel();
  const curCls = getColorClasses(cur.color);
  const isActive = current !== '';

  function renderOption(p: Project, depth: number, keyPrefix = 'proj') {
    const isSelected = current === p.slug;
    const isChild = depth > 0;
    const isFav = favorites.includes(p.slug);

    return (
      <div
        key={`${keyPrefix}-${p.slug}`}
        className={`w-full flex items-center gap-1 pr-2 hover:bg-slate-50 transition-colors ${
          isSelected ? 'bg-blue-50 text-blue-700' : 'text-slate-700'
        }`}
      >
        <button
          type="button"
          onClick={() => { onChange(p.slug); setOpen(false); }}
          className="flex-1 min-w-0 text-left px-3 py-2 flex items-center justify-between gap-2 cursor-pointer"
          style={isChild ? { paddingLeft: `${depth * 16 + 12}px` } : undefined}
        >
          <span className="flex items-center gap-2 min-w-0">
            <span className={`w-2 h-2 rounded-full shrink-0 ${getColorClasses(p.color).dot}`} />
            {isChild && <span className="text-slate-400 text-xs">└</span>}
            <span className="font-bold text-xs shrink-0">{p.prefix}</span>
            <span className="text-xs truncate">{p.name}</span>
          </span>
          <span className="text-[10px] font-mono opacity-60 shrink-0">{p.done_count ?? 0}/{p.task_count ?? 0}</span>
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleFavorite(p.slug);
          }}
          aria-label={isFav ? `Usuń projekt ${p.name} z ulubionych` : `Przypnij projekt ${p.name} do ulubionych`}
          aria-pressed={isFav}
          title={isFav ? 'Usuń z ulubionych' : 'Przypnij do ulubionych'}
          className={`p-1 rounded-md text-sm leading-none transition-colors shrink-0 cursor-pointer ${
            isFav
              ? 'text-amber-500 hover:text-amber-600'
              : 'text-slate-300 hover:text-amber-400'
          }`}
        >
          {isFav ? '★' : '☆'}
        </button>
      </div>
    );
  }

  function renderSubtree(parent: Project, depth: number) {
    const children = childrenOf(parent.slug);
    if (children.length === 0) return null;
    return (
      <div key={`sub-${parent.slug}`}>
        {children.map(c => (
          <div key={c.slug}>
            {renderOption(c, depth)}
            {renderSubtree(c, depth + 1)}
          </div>
        ))}
      </div>
    );
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
          isActive
            ? `${curCls.active} shadow-2xs`
            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
        }`}
        title="Przełącz projekt"
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${curCls.dot}`} />
        {cur.isFavorite && <span className="text-amber-500 leading-none" aria-hidden="true">★</span>}
        <span className="font-bold truncate max-w-[140px] sm:max-w-[180px]">{cur.label}</span>
        {cur.total > 0 && (
          <span className="text-[10px] font-mono opacity-60 ml-0.5">{cur.done}/{cur.total}</span>
        )}
        <svg className={`w-3 h-3 text-slate-400 transition-transform ml-0.5 ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 min-w-[290px] max-h-[70vh] flex flex-col overflow-hidden text-xs">
          <div className="overflow-y-auto py-1">
            <button
              type="button"
              onClick={() => { onChange(''); setOpen(false); }}
              className={`w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors ${
                current === '' ? 'bg-blue-50 text-blue-700 font-bold' : 'text-slate-700 font-medium'
              }`}
            >
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                <span>Wszystkie projekty</span>
              </span>
              <span className="text-[10px] font-mono opacity-60">
                {projects.reduce((s, p) => s + (p.done_count ?? 0), 0)}/{projects.reduce((s, p) => s + (p.task_count ?? 0), 0)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => { onChange('null'); setOpen(false); }}
              className={`w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between gap-2 border-t border-slate-100 transition-colors ${
                current === 'null' ? 'bg-amber-50 text-amber-700 font-bold' : 'text-slate-700 font-medium'
              }`}
              title="Zadania bez przypisanego projektu (backlog/inbox)"
            >
              <span className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>📥 Backlog</span>
              </span>
              <span className="text-[10px] font-mono opacity-60">{backlogCount}</span>
            </button>
            {favoriteProjects.length > 0 && (
              <div className="border-t border-slate-100 mt-1 pt-1">
                <div className="px-3.5 py-1 text-[10px] font-black uppercase tracking-widest text-amber-600 flex items-center gap-1">
                  <span aria-hidden="true">★</span>
                  <span>Ulubione</span>
                </div>
                {favoriteProjects.map(p => renderOption(p, 0, 'fav'))}
              </div>
            )}
            {rootProjects.length > 0 && (
              <div className="border-t border-slate-100 mt-1 pt-1">
                <div className="px-3.5 py-1 text-[10px] font-black uppercase tracking-widest text-slate-400">Projekty</div>
                {rootProjects.map(p => (
                  <div key={p.slug}>
                    {renderOption(p, 0)}
                    {renderSubtree(p, 1)}
                  </div>
                ))}
              </div>
            )}
          </div>
          {onCreateProject && canWrite !== false && (
            <div className="sticky bottom-0 border-t border-slate-100 bg-slate-50/80 p-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onCreateProject();
                }}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200/70 font-bold text-xs transition-colors cursor-pointer"
              >
                <span>＋</span>
                <span>Nowy projekt</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
