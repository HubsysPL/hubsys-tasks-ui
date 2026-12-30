import { useState } from 'react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

interface Endpoint {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  path: string;
  category: string;
  summary: string;
  description?: string;
  headers?: Record<string, string>;
  params?: Record<string, string>;
  bodyExample?: any;
  responseExample?: any;
}

const ENDPOINTS: Endpoint[] = [
  // TASKS
  {
    method: 'GET',
    path: '/api/tasks',
    category: 'Zadania (Tasks)',
    summary: 'Pobiera listę zadań z opcjonalnymi filtrami',
    params: { project: 'Slug projektu (opcjonalne)', status: 'Status zadania (TODO, IN_PROGRESS, REVIEW, BLOCKED, DONE)' },
    responseExample: {
      data: [
        {
          id: 'HUB-65',
          title: 'Opisy tasków',
          description: 'Szczegóły...',
          status: 'DONE',
          priority: 'MEDIUM',
          project: 'tasks',
          assignee: 'agent:antigravity',
          assignees: ['agent:antigravity'],
          tags: 'ui,editor',
          estimate_min: 60,
          created_at: '2026-08-22 14:00:00'
        }
      ]
    }
  },
  {
    method: 'POST',
    path: '/api/tasks',
    category: 'Zadania (Tasks)',
    summary: 'Tworzy nowe zadanie w zadanym projekcie',
    bodyExample: {
      title: 'Nowe zadanie integracji',
      description: 'Opis techniczny w Markdown',
      project: 'hubsys',
      priority: 'HIGH',
      tags: 'api,backend',
      estimate_min: 120
    },
    responseExample: {
      data: {
        id: 'HUB-76',
        title: 'Nowe zadanie integracji',
        status: 'TODO',
        priority: 'HIGH',
        project: 'hubsys'
      }
    }
  },
  {
    method: 'GET',
    path: '/api/tasks/{id}',
    category: 'Zadania (Tasks)',
    summary: 'Pobiera pojedyncze zadanie wraz z relacjami i subtaskami',
    responseExample: {
      data: {
        id: 'HUB-65',
        title: 'Opisy tasków',
        status: 'DONE',
        subtasks: [],
        links_out: [],
        links_in: []
      }
    }
  },
  {
    method: 'PATCH',
    path: '/api/tasks/{id}',
    category: 'Zadania (Tasks)',
    summary: 'Aktualizuje pola zadania (status, tytuł, projekt, priorytet itp.)',
    bodyExample: {
      status: 'IN_PROGRESS',
      priority: 'CRITICAL',
      project: 'tasks'
    },
    responseExample: {
      data: {
        id: 'HUB-65',
        status: 'IN_PROGRESS',
        priority: 'CRITICAL'
      }
    }
  },
  {
    method: 'POST',
    path: '/api/tasks/{id}/move',
    category: 'Zadania (Tasks)',
    summary: 'Zmienia status zadania (przeniesienie na tablicy Kanban)',
    bodyExample: { status: 'DONE' },
    responseExample: { ok: true, id: 'HUB-65', status: 'DONE' }
  },
  {
    method: 'POST',
    path: '/api/tasks/{id}/notes',
    category: 'Zadania (Tasks)',
    summary: 'Dodaje notatkę / komentarz do zadania',
    bodyExample: { content: 'Wdrożono poprawki na środowisku testowym.' },
    responseExample: { data: { id: 105, task_id: 'HUB-65', content: '...', created_at: '2026-08-23 00:00:00' } }
  },
  {
    method: 'POST',
    path: '/api/tasks/{id}/subtasks',
    category: 'Zadania (Tasks)',
    summary: 'Tworzy podzadanie (subtask) przypisane do wskazanego zadania',
    bodyExample: { title: 'Implementacja migracji bazy danych', priority: 'HIGH' },
    responseExample: { data: { id: 'HUB-77', parent_id: 'HUB-65', title: 'Implementacja migracji...' } }
  },

  // PROJECTS
  {
    method: 'GET',
    path: '/api/projects',
    category: 'Projekty (Projects)',
    summary: 'Lista wszystkich projektów wraz z licznikami zadań i postępem',
    responseExample: {
      data: [
        {
          slug: 'hubsys',
          name: 'Hubsys Central Bank',
          prefix: 'HUB',
          color: 'blue',
          is_active: true,
          status: 'active',
          task_count: 39,
          done_count: 28
        }
      ]
    }
  },
  {
    method: 'POST',
    path: '/api/projects',
    category: 'Projekty (Projects)',
    summary: 'Tworzy nowy projekt lub sub-projekt',
    bodyExample: {
      slug: 'hubcard',
      name: 'Hubsys Card Processing',
      prefix: 'HCD',
      color: 'emerald',
      parent_slug: 'hubsys',
      description: 'Moduł kart płatniczych'
    },
    responseExample: { data: { slug: 'hubcard', name: 'Hubsys Card Processing' } }
  },
  {
    method: 'PATCH',
    path: '/api/projects/{slug}',
    category: 'Projekty (Projects)',
    summary: 'Aktualizuje konfigurację projektu (nazwa, kolor, status)',
    bodyExample: { name: 'Hubsys Cards V2', color: 'violet' },
    responseExample: { data: { slug: 'hubcard', name: 'Hubsys Cards V2' } }
  },
  {
    method: 'DELETE',
    path: '/api/projects/{slug}',
    category: 'Projekty (Projects)',
    summary: 'Archiwizuje projekt (soft-delete, is_active=0, status=archived)',
    responseExample: { data: { archived: 'hubcard' } }
  },

  // AUTH & API KEYS
  {
    method: 'GET',
    path: '/api/auth/me',
    category: 'Autoryzacja i Klucze (Auth & Keys)',
    summary: 'Zwraca dane aktualnie zalogowanego użytkownika lub tożsamość agenta',
    responseExample: {
      data: {
        id: 1,
        name: 'Jan Kowalski',
        email: 'dev@example.com',
        role: 'admin',
        source: 'oauth'
      }
    }
  },
  {
    method: 'GET',
    path: '/api/keys',
    category: 'Autoryzacja i Klucze (Auth & Keys)',
    summary: 'Lista kluczy API / tokenów agentów powiązanych z kontem',
    responseExample: {
      data: [
        {
          id: 5,
          agent_name: 'agent:antigravity',
          key_prefix: 'htk_9f83a...',
          created_at: '2026-08-20 12:00:00',
          expires_at: '2026-09-19 12:00:00',
          is_active: true
        }
      ]
    }
  },
  {
    method: 'POST',
    path: '/api/keys',
    category: 'Autoryzacja i Klucze (Auth & Keys)',
    summary: 'Generuje nowy klucz API / PAT z opcjonalnym czasem ważności',
    bodyExample: {
      name: 'ci-runner',
      type: 'pat',
      expires_days: 30
    },
    responseExample: {
      data: {
        id: 6,
        agent_name: 'pat:ci-runner',
        token: 'htk_a72b84c0199e74...',
        expires_at: '2026-09-22 00:00:00',
        is_active: true
      }
    }
  },
  {
    method: 'POST',
    path: '/api/keys/{id}/revoke',
    category: 'Autoryzacja i Klucze (Auth & Keys)',
    summary: 'Natychmiast unieważnia wskazany klucz API',
    responseExample: { data: { id: 6, is_active: false } }
  },

  // SEARCH & STATS
  {
    method: 'GET',
    path: '/api/search?q={query}',
    category: 'Wyszukiwanie i Statystyki (Search & Stats)',
    summary: 'Wyszukiwanie globalne w zadaniach, projektach i tagach',
    responseExample: {
      data: {
        tasks: [],
        projects: [],
        members: [],
        tags: []
      }
    }
  },
  {
    method: 'GET',
    path: '/api/stats',
    category: 'Wyszukiwanie i Statystyki (Search & Stats)',
    summary: 'Zbiorcze statystyki zadań, projektów i członków',
    responseExample: {
      data: {
        total: 180,
        by_status: { TODO: 45, IN_PROGRESS: 12, DONE: 123 },
        by_project: { hubsys: 39, nexa: 19 }
      }
    }
  },
  {
    method: 'GET',
    path: '/api/openapi.json',
    category: 'Wyszukiwanie i Statystyki (Search & Stats)',
    summary: 'Pobiera pełną specyfikację OpenAPI 3.0 w formacie JSON',
    responseExample: { openapi: '3.0.3', info: { title: 'Hubsys Tasks API', version: '1.0.0' } }
  }
];

export function ApiDocsModal({ isOpen, onClose }: Props) {
  const [selectedCategory, setSelectedCategory] = useState<string>('Wszystkie');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  if (!isOpen) return null;

  const categories = ['Wszystkie', ...Array.from(new Set(ENDPOINTS.map(e => e.category)))];

  const filtered = ENDPOINTS.filter(e => {
    const matchesCat = selectedCategory === 'Wszystkie' || e.category === selectedCategory;
    const matchesSearch = !searchQuery.trim() ||
      e.path.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.method.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  function copySnippet(endpoint: Endpoint, index: number) {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : 'https://tasks.example.com';
    const curl = `curl -X ${endpoint.method} "${baseUrl}${endpoint.path}" \\\n  -H "Authorization: Bearer YOUR_HTK_TOKEN" \\\n  -H "Content-Type: application/json"${endpoint.bodyExample ? ` \\\n  -d '${JSON.stringify(endpoint.bodyExample)}'` : ''}`;
    navigator.clipboard.writeText(curl);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  }

  const METHOD_COLORS: Record<string, string> = {
    GET: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    POST: 'bg-blue-50 text-blue-700 border-blue-200',
    PATCH: 'bg-amber-50 text-amber-700 border-amber-200',
    DELETE: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn" onClick={onClose}>
      <div className="card w-full max-w-5xl bg-white shadow-2xl rounded-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-xl">
              📚
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-slate-900 tracking-tight">Dokumentacja API Hubsys Tasks</h2>
                <span className="badge bg-blue-100 text-blue-800 text-[10px] font-bold">OpenAPI 3.0</span>
              </div>
              <p className="text-xs text-slate-500">Specyfikacja REST API, schematy zapytań i przykłady integracji dla Agentów AI i CLI</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <a
              href="/api/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="btn-ghost !py-1.5 !px-3 text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              <span>⬇ openapi.json</span>
            </a>
            <button onClick={onClose} className="btn-ghost !p-2 text-slate-400 hover:text-slate-700 text-lg leading-none">✕</button>
          </div>
        </div>

        {/* Toolbar */}
        <div className="p-4 border-b border-slate-100 bg-white flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 text-xs font-bold">
            {categories.map(c => (
              <button
                key={c}
                onClick={() => setSelectedCategory(c)}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                  selectedCategory === c
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Filtruj endpointy..."
              className="input w-full !py-1.5 !text-xs font-medium pl-8"
            />
            <span className="absolute left-2.5 top-2 text-slate-400 text-xs">🔍</span>
          </div>
        </div>

        {/* Endpoints List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/50">
          {/* Quick Auth Info Banner */}
          <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-900 space-y-1">
            <div className="font-black flex items-center gap-1.5">
              <span>🔐</span>
              <span>Nagłówek autoryzacji:</span>
            </div>
            <p className="text-slate-700">
              Wszystkie zapytania API wymagają nagłówka <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-indigo-200 font-bold text-indigo-700">Authorization: Bearer htk_...</code> (klucz API) lub ciasteczka sesyjnego OAuth <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-indigo-200 font-bold text-indigo-700">tasks_session</code>.
            </p>
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-12 text-slate-400 font-bold text-xs">
              Brak endpointów spełniających kryteria
            </div>
          ) : (
            filtered.map((ep, idx) => (
              <div key={idx} className="card bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2 py-0.5 rounded-lg font-mono font-black text-[11px] border ${METHOD_COLORS[ep.method]}`}>
                      {ep.method}
                    </span>
                    <code className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded">
                      {ep.path}
                    </code>
                    <span className="text-xs text-slate-600 font-bold">— {ep.summary}</span>
                  </div>
                  <button
                    onClick={() => copySnippet(ep, idx)}
                    className="btn-ghost !py-1 !px-2.5 !text-[11px] font-bold text-slate-600 hover:text-blue-600 flex items-center gap-1 border border-slate-200"
                  >
                    <span>{copiedIndex === idx ? '✓ Skopiowano cURL' : '📋 Kopiuj cURL'}</span>
                  </button>
                </div>

                {ep.params && (
                  <div className="text-xs space-y-1">
                    <span className="font-bold text-slate-500 uppercase text-[10px] tracking-wider">Parametry URL / Query:</span>
                    <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                      {Object.entries(ep.params).map(([k, v]) => (
                        <div key={k} className="flex gap-1.5">
                          <code className="font-mono font-bold text-slate-800">{k}:</code>
                          <span className="text-slate-600">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {ep.bodyExample && (
                    <div>
                      <span className="font-bold text-slate-500 uppercase text-[10px] tracking-wider block mb-1">Przykładowe Body (JSON):</span>
                      <pre className="bg-slate-900 text-slate-100 p-2.5 rounded-lg text-[11px] font-mono overflow-x-auto max-h-40">
                        {JSON.stringify(ep.bodyExample, null, 2)}
                      </pre>
                    </div>
                  )}
                  {ep.responseExample && (
                    <div className={!ep.bodyExample ? 'md:col-span-2' : ''}>
                      <span className="font-bold text-slate-500 uppercase text-[10px] tracking-wider block mb-1">Przykładowa Odpowiedź (200 OK):</span>
                      <pre className="bg-slate-900 text-emerald-400 p-2.5 rounded-lg text-[11px] font-mono overflow-x-auto max-h-40">
                        {JSON.stringify(ep.responseExample, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span>Hubsys Tasks API v1.0.0 • Pełna integracja MCP & CLI</span>
          <button onClick={onClose} className="btn-ghost !py-1.5 !px-4 text-xs font-bold text-slate-700">
            Zamknij
          </button>
        </div>
      </div>
    </div>
  );
}
