import { useEffect, useState } from 'react';
import { api } from '../../api';
import { FlowNotificationPreferences } from '../../types';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const EVENT_META: Record<string, { label: string; description: string }> = {
  'task.assigned': {
    label: 'Przypisanie do zadania',
    description: 'Natychmiastowe powiadomienie, gdy ktoś przypisze Ci zadanie.',
  },
  'task.status_changed': {
    label: 'Zmiana statusu zadania',
    description: 'Zmiany kolumny (zwłaszcza Recenzja i Zablokowane) w Twoich zadaniach.',
  },
  'task.note_added': {
    label: 'Nowe komentarze i notatki',
    description: 'Podgląd nowego komentarza w zadaniach, do których jesteś przypisany/a.',
  },
  'project.invitation_created': {
    label: 'Zaproszenia do projektów',
    description: 'Powiadomienie o nowym zaproszeniu do zespołu lub organizacji.',
  },
};

export function FlowNotificationsModal({ isOpen, onClose }: Props) {
  const [prefs, setPrefs] = useState<FlowNotificationPreferences | null>(null);
  const [flowEnabled, setFlowEnabled] = useState(true);
  const [flowTarget, setFlowTarget] = useState('');
  const [flowEvents, setFlowEvents] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setFeedback(null);
    api.notifications.get()
      .then((data) => {
        setPrefs(data);
        setFlowEnabled(data.flow_enabled);
        setFlowTarget(data.flow_target ?? '');
        setFlowEvents(data.flow_events);
      })
      .catch((err: unknown) => {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Nie udało się pobrać ustawień powiadomień.',
        });
      })
      .finally(() => setLoading(false));
  }, [isOpen]);

  if (!isOpen) return null;

  function toggleEvent(eventKey: string) {
    setFlowEvents((prev) =>
      prev.includes(eventKey) ? prev.filter((item) => item !== eventKey) : [...prev, eventKey],
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await api.notifications.update({
        flow_enabled: flowEnabled,
        flow_target: flowTarget.trim() || null,
        flow_events: flowEvents,
      });
      setPrefs(updated);
      setFlowTarget(updated.flow_target ?? '');
      setFeedback({ type: 'ok', text: 'Zapisano preferencje powiadomień Hubsys Flow.' });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nie udało się zapisać ustawień.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await api.notifications.testFlow();
      setFeedback({
        type: 'ok',
        text: res.target
          ? `Wysłano testowe powiadomienie na Hubsys Flow (${res.target}).`
          : 'Wysłano testowe powiadomienie na Hubsys Flow.',
      });
    } catch (err: unknown) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Nie udało się wysłać wiadomości testowej.',
      });
    } finally {
      setTesting(false);
    }
  }

  const availableEvents = prefs?.available_events ?? Object.keys(EVENT_META);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div className="card w-full max-w-lg max-h-[90vh] overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-black text-slate-900">Powiadomienia Hubsys Flow</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Otrzymuj wiadomości w komunikatorze Hubsys Flow o zmianach w zadaniach i zaproszeniach.
            </p>
          </div>
          <button type="button" onClick={onClose} className="btn-ghost !p-1.5">✕</button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-slate-400 font-semibold">
            Ładowanie ustawień powiadomień...
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-4">
            {prefs && !prefs.hns_configured && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                <strong>Usługa powiadomień nie jest podłączona na tym serwerze.</strong>{' '}
                Administrator może ją włączyć zmiennymi <code className="font-mono">HNS_BASE_URL</code> i <code className="font-mono">HNS_API_KEY</code>.
              </div>
            )}

            {feedback && (
              <div
                className={`p-3 rounded-xl border text-xs font-semibold ${
                  feedback.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {feedback.type === 'ok' ? '✓ ' : '⚠ '}
                {feedback.text}
              </div>
            )}

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <div className="text-sm font-bold text-slate-900">Włącz powiadomienia na Hubsys Flow</div>
                <div className="text-[11px] text-slate-500">
                  Wiadomości bezpośrednie dostarczane przez Hubsys Notification Service.
                </div>
              </div>
              <input
                type="checkbox"
                checked={flowEnabled}
                onChange={(e) => setFlowEnabled(e.target.checked)}
                className="w-4 h-4 accent-blue-600 shrink-0"
              />
            </label>

            <div>
              <label className="label">Odbiorca w Hubsys Flow (opcjonalne nadpisanie)</label>
              <input
                type="text"
                value={flowTarget}
                onChange={(e) => setFlowTarget(e.target.value)}
                placeholder={prefs?.resolved_target || 'np. @twoj_tag, hid:1234567890 lub e-mail'}
                className="input font-mono text-xs"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Puste pole = automatyczne wykrycie z konta Hubsys WDO lub adresu e-mail
                {prefs?.resolved_target ? (
                  <> (<span className="font-mono text-slate-700">{prefs.resolved_target}</span>)</>
                ) : null}.
              </p>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                Zdarzenia do powiadomień
              </div>
              <div className="space-y-1.5">
                {availableEvents.map((eventKey) => {
                  const meta = EVENT_META[eventKey] ?? { label: eventKey, description: '' };
                  const checked = flowEvents.includes(eventKey);
                  return (
                    <label
                      key={eventKey}
                      className={`flex items-start gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                        checked ? 'bg-blue-50/50 border-blue-200' : 'bg-white border-slate-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!flowEnabled}
                        onChange={() => toggleEvent(eventKey)}
                        className="mt-0.5 w-4 h-4 accent-blue-600 shrink-0"
                      />
                      <div>
                        <div className="font-bold text-slate-800">{meta.label}</div>
                        {meta.description && <div className="text-[11px] text-slate-500">{meta.description}</div>}
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
              Powiadomienia grupowe dla całego projektu ustawisz w <strong>Projekty → Edytuj → Pokój Hubsys Flow</strong>.
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                disabled={testing || saving || (prefs !== null && !prefs.hns_configured)}
                onClick={handleTest}
                className="btn-secondary !text-xs"
              >
                {testing ? 'Wysyłam test...' : 'Wyślij test na Flow'}
              </button>
              <div className="flex items-center gap-2">
                <button type="button" onClick={onClose} className="btn-secondary !text-xs">
                  Zamknij
                </button>
                <button type="submit" disabled={saving} className="btn-primary !text-xs">
                  {saving ? 'Zapisuję...' : 'Zapisz ustawienia'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
