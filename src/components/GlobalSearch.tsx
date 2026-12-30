import { useState, useEffect, useRef, useMemo } from 'react';
import { renderInlineMd } from './TaskCard';
import { Task, Project, TeamMember, getColorClasses, STATUS_META, PRIORITY_META, TaskStatus, TaskPriority } from '../types';
import { api } from '../api';
import { formatMemberName } from '../utils';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  tasks: Task[];
  projects: Project[];
  members: TeamMember[];
  onSelectTask: (task: Task) => void;
  onSelectProject: (projectSlug: string) => void;
}

type TabType = 'all' | 'tasks' | 'projects' | 'members' | 'tags';

export function GlobalSearch({ isOpen, onClose, tasks, projects, members, onSelectTask, onSelectProject }: Props) {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<TabType>('all');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Focus input on open
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setSelectedIndex(0);
    } else {
      setQuery('');
      setActiveTab('all');
    }
  }, [isOpen]);

  // Extract all unique tags
  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of tasks) {
      if (!t.tags) continue;
      const splitted = t.tags.split(/[\s,]+/).map(x => x.trim().replace(/^#/, '')).filter(Boolean);
      for (const tag of splitted) {
        map.set(tag, (map.get(tag) || 0) + 1);
      }
    }
    return Array.from(map.entries()).map(([tag, count]) => ({ tag: `#${tag}`, count }));
  }, [tasks]);

  // Filter items
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Default: show recent tasks, active projects, team members, top tags
      return {
        tasks: tasks.slice(0, 8),
        projects: projects.filter(p => p.is_active).slice(0, 6),
        members: members.slice(0, 8),
        tags: allTags.slice(0, 8),
      };
    }

    const qCleanTag = q.replace(/^#/, '');

    const matchedTasks = tasks.filter(t =>
      (t.key && t.key.toLowerCase().includes(q)) ||
      t.id.toLowerCase().includes(q) ||
      (t.title && t.title.toLowerCase().includes(q)) ||
      (t.description && t.description.toLowerCase().includes(q)) ||
      (t.tags && t.tags.toLowerCase().includes(q)) ||
      (t.branch && t.branch.toLowerCase().includes(q)) ||
      (t.project && t.project.toLowerCase().includes(q)) ||
      (t.status && STATUS_META[t.status as TaskStatus]?.label.toLowerCase().includes(q)) ||
      (t.priority && PRIORITY_META[t.priority as TaskPriority]?.label.toLowerCase().includes(q))
    );

    const matchedProjects = projects.filter(p =>
      p.slug.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      p.prefix.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q))
    );

    const matchedMembers = members.filter(m =>
      m.name.toLowerCase().includes(q) ||
      (m.role && m.role.toLowerCase().includes(q)) ||
      (m.project_slug && m.project_slug.toLowerCase().includes(q))
    );

    const matchedTags = allTags.filter(t =>
      t.tag.toLowerCase().includes(q) || t.tag.toLowerCase().includes(qCleanTag)
    );

    return {
      tasks: matchedTasks,
      projects: matchedProjects,
      members: matchedMembers,
      tags: matchedTags,
    };
  }, [query, tasks, projects, members, allTags]);

  // Flattened list for keyboard navigation based on activeTab
  const flatItems = useMemo(() => {
    const items: Array<
      | { type: 'task'; data: Task }
      | { type: 'project'; data: Project }
      | { type: 'member'; data: TeamMember }
      | { type: 'tag'; data: { tag: string; count: number } }
    > = [];

    if (activeTab === 'all' || activeTab === 'tasks') {
      for (const t of filtered.tasks) items.push({ type: 'task', data: t });
    }
    if (activeTab === 'all' || activeTab === 'projects') {
      for (const p of filtered.projects) items.push({ type: 'project', data: p });
    }
    if (activeTab === 'all' || activeTab === 'members') {
      for (const m of filtered.members) items.push({ type: 'member', data: m });
    }
    if (activeTab === 'all' || activeTab === 'tags') {
      for (const tg of filtered.tags) items.push({ type: 'tag', data: tg });
    }

    return items;
  }, [filtered, activeTab]);

  // Reset selectedIndex when items change
  useEffect(() => {
    setSelectedIndex(0);
  }, [query, activeTab]);

  // Execute selected item
  function handleSelect(item: typeof flatItems[number]) {
    if (item.type === 'task') {
      onSelectTask(item.data);
      onClose();
    } else if (item.type === 'project') {
      onSelectProject(item.data.slug);
      onClose();
    } else if (item.type === 'tag') {
      setQuery(item.data.tag);
      setActiveTab('tasks');
    } else if (item.type === 'member') {
      onSelectProject(item.data.project_slug);
      onClose();
    }
  }

  // Keyboard navigation inside search
  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (flatItems.length === 0 ? 0 : (prev + 1) % flatItems.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (flatItems.length === 0 ? 0 : (prev - 1 + flatItems.length) % flatItems.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (flatItems[selectedIndex]) {
        handleSelect(flatItems[selectedIndex]);
      }
    }
  }

  // Scroll active item into view
  useEffect(() => {
    if (!listRef.current) return;
    const activeEl = listRef.current.querySelector(`[data-index="${selectedIndex}"]`);
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  const totalHits = filtered.tasks.length + filtered.projects.length + filtered.members.length + filtered.tags.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
      onKeyDown={handleKeyDown}
    >
      <div
        className="card w-full max-w-2xl bg-white shadow-2xl rounded-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[80vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Search header & input */}
        <div className="p-4 border-b border-slate-200 flex items-center gap-3 bg-slate-50/70">
          <svg className="w-5 h-5 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Szukaj zadań, ID (np. HUB-56), projektów, tagów (#search), zespołu..."
            className="flex-1 bg-transparent text-slate-900 placeholder-slate-400 text-sm sm:text-base outline-none font-medium"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="text-slate-400 hover:text-slate-600 text-xs px-1.5 py-0.5 rounded bg-slate-200"
              title="Wyczyść"
            >
              ✕
            </button>
          )}
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[11px] font-mono font-semibold text-slate-400 bg-white border border-slate-200 rounded shadow-sm">
            ESC
          </kbd>
        </div>

        {/* Category Tabs */}
        <div className="px-4 py-2 border-b border-slate-100 bg-white flex items-center gap-1.5 overflow-x-auto text-xs">
          <button
            onClick={() => setActiveTab('all')}
            className={`px-2.5 py-1 rounded-full font-bold transition-all ${
              activeTab === 'all' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Wszystko {query ? `(${totalHits})` : ''}
          </button>
          <button
            onClick={() => setActiveTab('tasks')}
            className={`px-2.5 py-1 rounded-full font-bold transition-all ${
              activeTab === 'tasks' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            📋 Zadania ({filtered.tasks.length})
          </button>
          <button
            onClick={() => setActiveTab('projects')}
            className={`px-2.5 py-1 rounded-full font-bold transition-all ${
              activeTab === 'projects' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            📁 Projekty ({filtered.projects.length})
          </button>
          <button
            onClick={() => setActiveTab('members')}
            className={`px-2.5 py-1 rounded-full font-bold transition-all ${
              activeTab === 'members' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            👥 Zespół ({filtered.members.length})
          </button>
          <button
            onClick={() => setActiveTab('tags')}
            className={`px-2.5 py-1 rounded-full font-bold transition-all ${
              activeTab === 'tags' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            🏷️ Tagi ({filtered.tags.length})
          </button>
        </div>

        {/* Results Container */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-2 space-y-4 max-h-[60vh]">
          {flatItems.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <div className="text-3xl mb-2">🔍</div>
              <p className="font-bold text-sm text-slate-600">Brak wyników dla „{query}”</p>
              <p className="text-xs text-slate-400 mt-1">Spróbuj wpisać inną frazę, ID zadania lub tag (np. #infra)</p>
            </div>
          ) : (
            <>
              {/* TASKS SECTION */}
              {(activeTab === 'all' || activeTab === 'tasks') && filtered.tasks.length > 0 && (
                <div>
                  {activeTab === 'all' && (
                    <div className="px-3 py-1 text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center justify-between">
                      <span>📋 Zadania</span>
                      <span>{filtered.tasks.length}</span>
                    </div>
                  )}
                  <div className="space-y-1">
                    {filtered.tasks.map(t => {
                      const itemIdx = flatItems.findIndex(x => x.type === 'task' && x.data.id === t.id);
                      const isSelected = selectedIndex === itemIdx;
                      const proj = projects.find(p => p.slug.toLowerCase() === (t.project || '').toLowerCase());
                      const colorCls = getColorClasses(proj?.color || 'slate');
                      const status = STATUS_META[t.status] || { label: t.status, dot: 'bg-slate-400', color: 'text-slate-600' };
                      const priority = PRIORITY_META[t.priority] || { label: t.priority, badge: 'bg-slate-100 text-slate-600' };

                      return (
                        <div
                          key={t.id}
                          data-index={itemIdx}
                          onClick={() => handleSelect({ type: 'task', data: t })}
                          onMouseEnter={() => setSelectedIndex(itemIdx)}
                          className={`px-3 py-2.5 rounded-xl cursor-pointer transition-all flex items-center justify-between gap-3 ${
                            isSelected
                              ? 'bg-blue-50 border border-blue-200 shadow-sm text-slate-900'
                              : 'hover:bg-slate-50 border border-transparent text-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span className={`px-2 py-0.5 rounded text-[11px] font-black tracking-wide border shrink-0 ${colorCls.pill}`}>
                              {t.key || t.id}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-xs sm:text-sm truncate" dangerouslySetInnerHTML={{ __html: renderInlineMd(t.title) }} />
                              {t.tags && (
                                <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                  {t.tags}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={`badge text-[10px] ${priority.badge}`}>
                              {priority.label}
                            </span>
                            <span className="flex items-center gap-1 text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
                              <span className={`w-1.5 h-1.5 rounded-full ${status.dot}`} />
                              <span className="hidden sm:inline">{status.label}</span>
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* PROJECTS SECTION */}
              {(activeTab === 'all' || activeTab === 'projects') && filtered.projects.length > 0 && (
                <div>
                  {activeTab === 'all' && (
                    <div className="px-3 py-1 text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center justify-between">
                      <span>📁 Projekty</span>
                      <span>{filtered.projects.length}</span>
                    </div>
                  )}
                  <div className="space-y-1">
                    {filtered.projects.map(p => {
                      const itemIdx = flatItems.findIndex(x => x.type === 'project' && x.data.slug === p.slug);
                      const isSelected = selectedIndex === itemIdx;
                      const colorCls = getColorClasses(p.color);

                      return (
                        <div
                          key={p.slug}
                          data-index={itemIdx}
                          onClick={() => handleSelect({ type: 'project', data: p })}
                          onMouseEnter={() => setSelectedIndex(itemIdx)}
                          className={`px-3 py-2.5 rounded-xl cursor-pointer transition-all flex items-center justify-between gap-3 ${
                            isSelected
                              ? 'bg-blue-50 border border-blue-200 shadow-sm text-slate-900'
                              : 'hover:bg-slate-50 border border-transparent text-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className={`w-3 h-3 rounded-full shrink-0 ${colorCls.dot}`} />
                            <div className="min-w-0">
                              <div className="font-bold text-xs sm:text-sm flex items-center gap-1.5">
                                <span>{p.name}</span>
                                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-500">
                                  {p.prefix}
                                </span>
                              </div>
                              {p.description && (
                                <p className="text-[11px] text-slate-400 truncate max-w-md mt-0.5">
                                  {p.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="text-xs font-mono font-bold text-slate-600">
                              {p.done_count}/{p.task_count} zadań
                            </span>
                            <span className="block text-[10px] text-blue-600 font-bold">Filtruj tablicę →</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TEAM MEMBERS SECTION */}
              {(activeTab === 'all' || activeTab === 'members') && filtered.members.length > 0 && (
                <div>
                  {activeTab === 'all' && (
                    <div className="px-3 py-1 text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center justify-between">
                      <span>👥 Zespół</span>
                      <span>{filtered.members.length}</span>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {filtered.members.map(m => {
                      const itemIdx = flatItems.findIndex(x => x.type === 'member' && x.data.id === m.id);
                      const isSelected = selectedIndex === itemIdx;
                      const cleanName = formatMemberName(m.name);

                      return (
                        <div
                          key={m.id}
                          data-index={itemIdx}
                          onClick={() => handleSelect({ type: 'member', data: m })}
                          onMouseEnter={() => setSelectedIndex(itemIdx)}
                          className={`px-3 py-2 rounded-xl cursor-pointer transition-all flex items-center justify-between gap-2 ${
                            isSelected
                              ? 'bg-blue-50 border border-blue-200 shadow-sm text-slate-900'
                              : 'hover:bg-slate-50 border border-transparent text-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                              {(cleanName.charAt(0) || '?').toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold text-xs truncate">{cleanName}</div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {m.project_slug} • {m.role}
                              </div>
                            </div>
                          </div>
                          <span className="text-[10px] font-mono font-bold bg-slate-100 px-1.5 py-0.5 rounded text-slate-600">
                            {m.task_count} zad.
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAGS SECTION */}
              {(activeTab === 'all' || activeTab === 'tags') && filtered.tags.length > 0 && (
                <div>
                  {activeTab === 'all' && (
                    <div className="px-3 py-1 text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center justify-between">
                      <span>🏷️ Tagi</span>
                      <span>{filtered.tags.length}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5 p-1">
                    {filtered.tags.map(tg => {
                      const itemIdx = flatItems.findIndex(x => x.type === 'tag' && x.data.tag === tg.tag);
                      const isSelected = selectedIndex === itemIdx;

                      return (
                        <button
                          key={tg.tag}
                          data-index={itemIdx}
                          onClick={() => handleSelect({ type: 'tag', data: tg })}
                          onMouseEnter={() => setSelectedIndex(itemIdx)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                            isSelected
                              ? 'bg-blue-600 text-white shadow-sm'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                          }`}
                        >
                          <span>{tg.tag}</span>
                          <span className={`text-[10px] font-mono px-1 rounded ${isSelected ? 'bg-blue-700 text-blue-100' : 'bg-slate-200 text-slate-600'}`}>
                            {tg.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer shortcuts */}
        <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50 text-[11px] text-slate-500 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span><kbd className="font-mono bg-white border border-slate-200 px-1 py-0.5 rounded shadow-sm font-semibold">↑</kbd> <kbd className="font-mono bg-white border border-slate-200 px-1 py-0.5 rounded shadow-sm font-semibold">↓</kbd> Nawiguj</span>
            <span><kbd className="font-mono bg-white border border-slate-200 px-1 py-0.5 rounded shadow-sm font-semibold">↵</kbd> Wybierz</span>
            <span><kbd className="font-mono bg-white border border-slate-200 px-1 py-0.5 rounded shadow-sm font-semibold">ESC</kbd> Zamknij</span>
          </div>
          <span className="font-medium text-slate-400">Wyszukiwarka Ekosystemu</span>
        </div>
      </div>
    </div>
  );
}
