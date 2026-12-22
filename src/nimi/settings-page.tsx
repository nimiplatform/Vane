import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { requireNimiRuntime } from '@nimiplatform/app-shell';
import { useVane } from './client-context';
import { defaultSettings, type VaneSettings } from './contracts';
import { setClientSettings } from '../lib/config/clientRegistry';

const field =
  'w-full rounded-lg border border-light-200 dark:border-dark-200 bg-light-primary dark:bg-dark-primary px-3 py-2 text-sm';

export default function SettingsPage() {
  const vane = useVane();
  const isGuest = vane.kind === 'guest';
  const [params] = useSearchParams();
  const [section, setSection] = useState(params.get('section') === 'preferences' ? 'preferences' : 'search');
  const [settings, setSettings] = useState<VaneSettings>(defaultSettings);
  const [loading, setLoading] = useState(!isGuest);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (isGuest) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    void vane.settings
      .get(controller.signal)
      .then((value) => {
        if (controller.signal.aborted) return;
        setSettings(value);
        setClientSettings(value);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setMessage(error instanceof Error ? error.message : String(error));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [vane, isGuest]);

  if (isGuest) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8 text-black/80 dark:text-white/80 space-y-4">
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-black/70 dark:text-white/70">
          Search services and research preferences are stored in your PC Vane workspace.
        </p>
        <button
          type="button"
          onClick={() =>
            void requireNimiRuntime({
              feature: 'PC workspace settings',
              action: 'storage',
            })
          }
          className="rounded-lg bg-[#24A0ED] px-4 py-2 text-sm text-white"
        >
          Connect PC workspace
        </button>
      </div>
    );
  }

  const save = async () => {
    setBusy(true);
    setMessage('');
    try {
      const saved = await vane.settings.save(settings);
      setSettings(saved);
      setClientSettings(saved);
      setMessage('Settings saved.');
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
      {loading ? (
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
                    Your PC sends queries to the search service. Manage its address on your PC.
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
                      Use a SearxNG address that accepts JSON searches.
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
