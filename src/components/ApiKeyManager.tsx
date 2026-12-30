import { useState, useEffect } from 'react';
import { ApiKey, CreatedApiKey } from '../types';
import { api } from '../api';
import { formatShortDateTime } from '../utils';
import { InlineConfirm } from './common/InlineConfirm';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export function ApiKeyManager({ isOpen, onClose }: Props) {
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [keyName, setKeyName] = useState('');
  const [keyType, setKeyType] = useState<'agent' | 'pat'>('agent');
  const [expiresDays, setExpiresDays] = useState<number>(30);
  const [creating, setCreating] = useState(false);
  const [createdToken, setCreatedToken] = useState<CreatedApiKey | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState<string | null>(null);

  // Filter
  const [filter, setFilter] = useState<'all' | 'active' | 'revoked'>('all');
  const [pendingAction, setPendingAction] = useState<{ kind: 'revoke' | 'delete'; id: number | string; name: string } | null>(null);

  async function loadKeys() {
    setLoading(true);
    setError(null);
    try {
      const data = await api.keys.list();
      setKeys(data);
    } catch (err: any) {
      setError(err.message || 'Nie udało się pobrać listy kluczy');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (isOpen) {
      loadKeys();
      setCreatedToken(null);
      setKeyName('');
      setExpiresDays(30);
    }
  }, [isOpen]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!keyName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await api.keys.create({
        name: keyName.trim(),
        type: keyType,
        expires_days: expiresDays > 0 ? expiresDays : null,
      });
      setCreatedToken(res);
      setKeyName('');
      await loadKeys();
    } catch (err: any) {
      setError(err.message || 'Błąd podczas tworzenia klucza API');
    } finally {
      setCreating(false);
    }
  }

  async function executePendingAction() {
    if (!pendingAction) return;
    setError(null);
    try {
      if (pendingAction.kind === 'revoke') {
        await api.keys.revoke(pendingAction.id);
      } else {
        await api.keys.delete(pendingAction.id);
      }
      setPendingAction(null);
      await loadKeys();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Operacja na kluczu API nie powiodła się');
    }
  }

  function copyToClipboard(text: string, snippetKey?: string) {
    navigator.clipboard.writeText(text);
    if (snippetKey) {
      setCopiedSnippet(snippetKey);
      setTimeout(() => setCopiedSnippet(null), 2000);
    } else {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  if (!isOpen) return null;

  const filteredKeys = keys.filter(k => {
    if (filter === 'active') return k.is_active;
    if (filter === 'revoked') return !k.is_active;
    return true;
  });

  const activeCount = keys.filter(k => k.is_active).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="card w-full max-w-3xl bg-white shadow-2xl rounded-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-xl">
              🔑
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900 tracking-tight">Klucze API i Tokeny Agenta</h2>
              <p className="text-xs text-slate-500">Zarządzaj dostępem dla AI Agentów (MCP/CLI) oraz Personal Access Tokens (PAT)</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="btn-ghost !p-2 text-slate-400 hover:text-slate-700"
            title="Zamknij"
          >
            ✕
          </button>
        </div>

        {/* Modal Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {error && (
            <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 flex items-center justify-between">
              <span>⚠ {error}</span>
              <button onClick={() => setError(null)} className="text-rose-500 hover:text-rose-800">✕</button>
            </div>
          )}

          {/* ONE-TIME REVEAL BANNER */}
          {createdToken && (
            <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 border-2 border-emerald-400 shadow-md animate-slideDown space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">🎉</span>
                  <div>
                    <h3 className="text-sm font-black text-emerald-900">
                      Nowy klucz API został pomyślnie wygenerowany!
                    </h3>
                    <p className="text-xs text-emerald-700 font-medium">
                      Dla identyfikatora: <strong className="font-mono">{createdToken.agent_name}</strong>
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setCreatedToken(null)}
                  className="text-emerald-700 hover:text-emerald-900 text-xs font-bold px-2 py-1 bg-emerald-100 rounded-lg"
                >
                  Ukryj
                </button>
              </div>

              {/* Token box */}
              <div className="bg-slate-900 rounded-xl p-3 flex items-center justify-between gap-3 border border-slate-800">
                <code className="text-emerald-400 font-mono text-xs sm:text-sm break-all select-all font-bold">
                  {createdToken.token}
                </code>
                <button
                  onClick={() => copyToClipboard(createdToken.token)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all shrink-0 ${
                    copied
                      ? 'bg-emerald-500 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow'
                  }`}
                >
                  {copied ? '✓ Skopiowano!' : 'Kopiuj klucz'}
                </button>
              </div>

              <div className="text-[11px] text-amber-800 bg-amber-50/90 border border-amber-300 p-2.5 rounded-xl flex items-start gap-2">
                <span className="text-sm">⚠️</span>
                <span>
                  <strong>Ważne:</strong> Skopiuj ten klucz teraz. Ze względów bezpieczeństwa nie będzie możliwości ponownego jego odczytania z serwera.
                </span>
              </div>

              {/* Quick config snippets */}
              <div className="pt-2 border-t border-emerald-200/70 space-y-2">
                <div className="text-xs font-bold text-emerald-900 uppercase tracking-wider">Szybka konfiguracja:</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  {/* CLI export */}
                  <div className="bg-white/80 border border-emerald-200 rounded-xl p-2.5 flex flex-col justify-between">
                    <div className="font-bold text-slate-700 mb-1 flex items-center justify-between">
                      <span>CLI / Terminal (Bash)</span>
                      <button
                        onClick={() => copyToClipboard(`export TASKS_API_KEY="${createdToken.token}"`, 'bash')}
                        className="text-[10px] text-emerald-700 font-bold hover:underline"
                      >
                        {copiedSnippet === 'bash' ? '✓ Skopiowano' : 'Kopiuj'}
                      </button>
                    </div>
                    <code className="bg-slate-100 p-1.5 rounded font-mono text-[11px] text-slate-800 truncate block">
                      export TASKS_API_KEY="{createdToken.token}"
                    </code>
                  </div>

                  {/* MCP JSON */}
                  <div className="bg-white/80 border border-emerald-200 rounded-xl p-2.5 flex flex-col justify-between">
                    <div className="font-bold text-slate-700 mb-1 flex items-center justify-between">
                      <span>MCP Server (~/.mcp.json)</span>
                      <button
                        onClick={() => copyToClipboard(JSON.stringify({
                          mcpServers: {
                            tasks: {
                              command: "python3",
                              args: ["/path/to/tasks_mcp_server.py"],
                              env: { TASKS_API_KEY: createdToken.token }
                            }
                          }
                        }, null, 2), 'mcp')}
                        className="text-[10px] text-emerald-700 font-bold hover:underline"
                      >
                        {copiedSnippet === 'mcp' ? '✓ Skopiowano' : 'Kopiuj'}
                      </button>
                    </div>
                    <code className="bg-slate-100 p-1.5 rounded font-mono text-[10px] text-slate-800 truncate block">
                      "env": &#123; "TASKS_API_KEY": "{createdToken.token.substring(0, 12)}..." &#125;
                    </code>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* GENERATE NEW KEY SECTION */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
              <span>➕</span>
              <span>Generuj nowy klucz API / token</span>
            </h3>

            <form onSubmit={handleCreate} className="space-y-4">
              {/* Type selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label
                  onClick={() => setKeyType('agent')}
                  className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex items-start gap-3 ${
                    keyType === 'agent'
                      ? 'border-blue-600 bg-blue-50/50 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="keyType"
                    checked={keyType === 'agent'}
                    onChange={() => setKeyType('agent')}
                    className="mt-1"
                  />
                  <div>
                    <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                      <span>🤖</span>
                      <span>AI Agent Token</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Dla Claude, Antigravity, Cursor, OpenCode, Aider (prefix: <code className="font-mono text-slate-700">agent:</code>)
                    </p>
                  </div>
                </label>

                <label
                  onClick={() => setKeyType('pat')}
                  className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex items-start gap-3 ${
                    keyType === 'pat'
                      ? 'border-blue-600 bg-blue-50/50 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="keyType"
                    checked={keyType === 'pat'}
                    onChange={() => setKeyType('pat')}
                    className="mt-1"
                  />
                  <div>
                    <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                      <span>👤</span>
                      <span>Personal Access Token (PAT)</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Dla skryptów, curl, webhooków, narzędzi deweloperskich (prefix: <code className="font-mono text-slate-700">pat:</code>)
                    </p>
                  </div>
                </label>
              </div>

              {/* Name input, Expiration & submit */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2 relative">
                  <input
                    type="text"
                    value={keyName}
                    onChange={e => setKeyName(e.target.value)}
                    placeholder={keyType === 'agent' ? 'np. antigravity-cli, claude-desktop, cursor' : 'np. my-laptop, ci-runner, backup-script'}
                    className="input w-full !py-2 !text-xs font-medium"
                    required
                  />
                </div>
                <div>
                  <select
                    value={expiresDays}
                    onChange={e => setExpiresDays(Number(e.target.value))}
                    className="input w-full !py-2 !text-xs font-medium bg-white"
                  >
                    <option value={7}>Ważność: 7 dni</option>
                    <option value={30}>Ważność: 30 dni (zalecane)</option>
                    <option value={90}>Ważność: 90 dni (3 mies.)</option>
                    <option value={365}>Ważność: 1 rok</option>
                    <option value={0}>Bezterminowo (nigdy)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={creating || !keyName.trim()}
                  className="btn-primary !py-2 !px-6 !text-xs shrink-0 flex items-center justify-center gap-2"
                >
                  {creating ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Generowanie...</span>
                    </>
                  ) : (
                    <>
                      <span>🔑 Generuj klucz</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* LIST OF EXISTING KEYS */}
          <div className="space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">
                  Twoje klucze API ({keys.length})
                </h3>
                <span className="badge bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-bold">
                  {activeCount} aktywnych
                </span>
              </div>

              {/* Filter tabs */}
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs">
                <button
                  onClick={() => setFilter('all')}
                  className={`px-2.5 py-1 rounded font-bold transition-all ${
                    filter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Wszystkie ({keys.length})
                </button>
                <button
                  onClick={() => setFilter('active')}
                  className={`px-2.5 py-1 rounded font-bold transition-all ${
                    filter === 'active' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Aktywne ({activeCount})
                </button>
                <button
                  onClick={() => setFilter('revoked')}
                  className={`px-2.5 py-1 rounded font-bold transition-all ${
                    filter === 'revoked' ? 'bg-white text-rose-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Zrevokowane ({keys.length - activeCount})
                </button>
              </div>
            </div>

            {loading ? (
              <div className="text-center py-10 text-slate-400">
                <div className="w-6 h-6 border-2 border-slate-300 border-t-blue-600 rounded-full animate-spin mx-auto mb-2" />
                <p className="text-xs font-bold">Ładowanie kluczy...</p>
              </div>
            ) : filteredKeys.length === 0 ? (
              <div className="text-center py-8 bg-slate-50 rounded-xl border border-slate-200 text-slate-400">
                <div className="text-2xl mb-1">🔑</div>
                <p className="text-xs font-bold text-slate-600">Brak kluczy API w tej kategorii</p>
                <p className="text-[11px] text-slate-400 mt-0.5">Wygeneruj pierwszy klucz za pomocą formularza powyżej</p>
              </div>
            ) : (
              <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                {filteredKeys.map(k => {
                  const isAgent = k.agent_name.startsWith('agent:') || k.agent_name.startsWith('mcp:');
                  const isPat = k.agent_name.startsWith('pat:');
                  const isExpired = k.expires_at ? new Date(k.expires_at).getTime() < Date.now() : false;

                  return (
                    <div
                      key={k.id}
                      className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        k.is_active && !isExpired ? 'bg-white hover:bg-slate-50/80' : 'bg-slate-50/60 opacity-75'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm shrink-0 mt-0.5 ${
                          isAgent ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' :
                          isPat ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                          'bg-slate-100 text-slate-700'
                        }`}>
                          {isAgent ? '🤖' : isPat ? '👤' : '⚙️'}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-xs text-slate-900 truncate">
                              {k.agent_name}
                            </span>
                            <span className="font-mono text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded border border-slate-200">
                              {k.key_prefix}
                            </span>
                            {k.revoked_at ? (
                              <span className="badge bg-rose-50 text-rose-700 border-rose-200 text-[10px] font-bold">
                                ✕ Zrevokowany
                              </span>
                            ) : isExpired ? (
                              <span className="badge bg-amber-50 text-amber-700 border-amber-200 text-[10px] font-bold">
                                ⏱ Wygasł
                              </span>
                            ) : (
                              <span className="badge bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-bold">
                                ✓ Aktywny
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-[11px] text-slate-400 mt-1 flex-wrap">
                            <span>Utworzono: {formatShortDateTime(k.created_at)}</span>
                            <span>•</span>
                            <span>
                              {k.expires_at ? (
                                <span className={isExpired ? 'text-amber-600 font-medium' : ''}>
                                  Wygasa: {formatShortDateTime(k.expires_at)}
                                </span>
                              ) : (
                                <span>Bezterminowy</span>
                              )}
                            </span>
                            <span>•</span>
                            <span>
                              Ostatnie użycie: {k.last_used_at ? formatShortDateTime(k.last_used_at) : 'Nigdy'}
                            </span>
                            {k.revoked_at && (
                              <>
                                <span>•</span>
                                <span className="text-rose-500">Zrevokowano: {formatShortDateTime(k.revoked_at)}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        {pendingAction?.id === k.id ? (
                          <InlineConfirm
                            message={pendingAction.kind === 'revoke' ? `Unieważnić "${k.agent_name}"?` : `Usunąć "${k.agent_name}"?`}
                            confirmLabel={pendingAction.kind === 'revoke' ? 'Unieważnij' : 'Usuń'}
                            onCancel={() => setPendingAction(null)}
                            onConfirm={executePendingAction}
                          />
                        ) : k.is_active && !isExpired ? (
                          <button
                            onClick={() => setPendingAction({ kind: 'revoke', id: k.id, name: k.agent_name })}
                            className="px-2.5 py-1 rounded-lg text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 transition-all"
                            title="Unieważnij ten klucz natychmiast"
                          >
                            Unieważnij
                          </button>
                        ) : (
                          <button
                            onClick={() => setPendingAction({ kind: 'delete', id: k.id, name: k.agent_name })}
                            className="px-2 py-1 rounded-lg text-xs text-slate-400 hover:text-rose-600 hover:bg-slate-100 transition-all"
                            title="Usuń wpis"
                          >
                            Usuń
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <span>Klucze są przechowywane jako hashe SHA-256 w bazie danych.</span>
          <button
            onClick={onClose}
            className="btn-ghost !py-1.5 !px-4 !text-xs font-bold text-slate-700"
          >
            Zamknij
          </button>
        </div>
      </div>
    </div>
  );
}
