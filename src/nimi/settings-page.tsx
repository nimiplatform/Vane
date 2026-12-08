import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { NimiAIConfigSnapshot } from '@nimiplatform/sdk/ai';
import { useVane, useRemoteScope } from './client-context';
import { useNimiShell } from './shell-context';
import { defaultSettings, type VaneSettings } from './contracts';
import { setClientSettings } from '../lib/config/clientRegistry';

const field =
  'w-full rounded-lg border border-light-200 dark:border-dark-200 bg-light-primary dark:bg-dark-primary px-3 py-2 text-sm';

export default function SettingsPage() {
  const vane = useVane();
  const scope = useRemoteScope();
  const { slotVersion } = useNimiShell();
  const [params] = useSearchParams();
  const [section, setSection] = useState(params.get('section') ?? 'search');
  const [settings, setSettings] = useState<VaneSettings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [ai, setAI] = useState<NimiAIConfigSnapshot>();
  const textSelection = ai?.effectiveSelections.find(
    (selection) => selection.capabilityContract === 'text.generate',
  );

  useEffect(() => {
    void vane.settings
      .get()
      .then((value) => {
        setSettings(value);
        setClientSettings(value);
      })
      .catch((error) => setMessage(error.message))
      .finally(() => setLoading(false));
  }, [vane]);

  useEffect(() => {
    let active = true;
    const readConfig = vane.kind === 'desktop'
      ? () => vane.aiConfig.get()
      : scope
        ? () => scope.client.aiConfig.get()
        : null;
    if (!readConfig) {
      setAI(undefined);
      return;
    }
    void readConfig()
      .then((snapshot) => {
        if (active) setAI(snapshot);
      })
      .catch(() => {
        if (active) setAI(undefined);
      });
    return () => {
      active = false;
    };
  }, [vane, scope, slotVersion]);

  const save = async () => {
    setBusy(true);
    setMessage('');
    try {
      const saved = await vane.settings.save(settings);
      setSettings(saved);
      setClientSettings(saved);
      setMessage('Settings saved for your current Nimi account.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 text-black/80 dark:text-white/80">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <div
        className="my-5 flex gap-2"
        role="tablist"
        aria-label="Settings sections"
      >
        {[
          ['search', 'Search'],
          ['ai', 'AI models'],
          ['preferences', 'Preferences'],
        ].map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={section === id}
            onClick={() => setSection(id)}
            className={`rounded-lg px-4 py-2 text-sm ${section === id ? 'bg-light-200 dark:bg-dark-200' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>
      {section === 'ai' ? (
        <div className="space-y-4">
          <p className="text-sm">
            Vane uses Nimi for text, tool calls, structured replies and document
            embeddings. Choose a text configuration with tools and structured
            output enabled in Nimi.
          </p>
          {textSelection?.capabilityProfile?.detail?.oneofKind === 'text'
            && textSelection.capabilityProfile.detail.text.structuredOutput?.strictJsonSchemaSync === false && (
            <p role="status" className="text-sm text-amber-700 dark:text-amber-300">
              The selected text model cannot generate Vane’s structured research plan.
              Choose a text model that supports strict JSON Schema responses.
            </p>
          )}
          {vane.kind === 'web' && !scope ? (
            <p className="text-sm text-black/60 dark:text-white/60">
              {scope === undefined
                ? 'Open PC Vane to configure research models.'
                : 'Reconnect to view or change your research models.'}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-2 rounded-xl border border-light-200 p-4 dark:border-dark-200">
                <div className="text-sm font-medium">Research Model</div>
                <p className="text-xs text-black/60 dark:text-white/60">
                  Primary text, tool calling, and structured research planning (`text.generate`).
                </p>
                <div className="pt-1">
                  <nimi-model-pill slot-id="main" />
                </div>
              </div>
              <div className="flex flex-col gap-2 rounded-xl border border-light-200 p-4 dark:border-dark-200">
                <div className="text-sm font-medium">Document Embeddings</div>
                <p className="text-xs text-black/60 dark:text-white/60">
                  Embedding model for indexing and searching uploaded documents (`text.embed`).
                </p>
                <div className="pt-1">
                  <nimi-model-pill slot-id="embed" />
                </div>
              </div>
            </div>
          )}
        </div>
      ) : loading ? (
        <p>Loading settings…</p>
      ) : (
        <div className="space-y-5">
          {section === 'search' ? (
            <>
              {vane.kind === 'web' ? (
                <div className="space-y-3 text-sm">
                  <p>
                    {settings.searxngURL
                      ? 'A search service is configured in the PC workspace.'
                      : 'Web research needs a search service. Configure and test SearxNG in PC Vane → Settings → Search.'}
                  </p>
                  <p>
                    The PC makes search requests. This browser uses the same saved research library; no search credentials or local service address are copied here.
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <label
                      className="mb-2 block text-sm font-medium"
                      htmlFor="searxng-url"
                    >
                      SearxNG service address
                    </label>
                    <input
                      id="searxng-url"
                      type="url"
                      className={field}
                      placeholder="https://search.example.com"
                      value={settings.searxngURL}
                      onChange={(event) =>
                        setSettings({ ...settings, searxngURL: event.target.value })
                      }
                    />
                    <p className="mt-2 text-sm text-black/60 dark:text-white/60">
                      Use a SearxNG service that accepts JSON searches. Vane
                      remembers this address for the current Nimi account. No local
                      configuration file is needed.
                    </p>
                  </div>
                  <button
                    disabled={busy || !settings.searxngURL}
                    className="rounded-lg border border-light-200 dark:border-dark-200 px-4 py-2 text-sm disabled:opacity-50"
                    onClick={async () => {
                      setBusy(true);
                      setMessage('Testing the search service…');
                      try {
                        const result = await vane.settings.testSearch(
                          settings.searxngURL,
                        );
                        setMessage(
                          `Connected. The service returned ${result.resultCount} results for the test query.`,
                        );
                      } catch (error) {
                        setMessage(
                          error instanceof Error ? error.message : String(error),
                        );
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Test connection
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <label className="block text-sm">
                Response instructions
                <textarea
                  rows={5}
                  className={`${field} mt-2`}
                  value={settings.systemInstructions}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      systemInstructions: event.target.value,
                    })
                  }
                />
              </label>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={settings.showWeatherWidget}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      showWeatherWidget: event.target.checked,
                    })
                  }
                />{' '}
                Show weather on the home page
              </label>
              <label className="flex gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={settings.showNewsWidget}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      showNewsWidget: event.target.checked,
                    })
                  }
                />{' '}
                Show news on the home page
              </label>
              <label className="block text-sm">
                Weather units
                <select
                  className={`${field} mt-2`}
                  value={settings.measurementUnit}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      measurementUnit: event.target.value as
                        'metric' | 'imperial',
                    })
                  }
                >
                  <option value="metric">Metric</option>
                  <option value="imperial">Imperial</option>
                </select>
              </label>
            </>
          )}
          {(vane.kind === 'desktop' || section === 'preferences') && (
            <div>
              <button
                disabled={busy}
                onClick={() => void save()}
                className="rounded-lg bg-[#24A0ED] px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                {busy ? 'Working…' : 'Save settings'}
              </button>
            </div>
          )}
          {message && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
