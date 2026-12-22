import { createRoot } from 'react-dom/client';
import { useEffect, useMemo, useState } from 'react';
import { Toaster } from 'sonner';
import { requireNimiRuntime } from '@nimiplatform/app-shell';
import { ensureNimiShellMounted } from '@nimiplatform/app-shell/runtime';
import { vane } from './nimi/client';
import {
  isRevokedSnapshot,
  NimiShellProvider,
  resolveStableViewKey,
  useNimiShell,
} from './nimi/shell-context';
import { resetClientSettings, setClientSettings } from './lib/config/clientRegistry';
import ThemeProvider from './components/theme/Provider';
import { VaneClientProvider, type VaneClient } from './nimi/client-context';
import { Workspace } from './workspace';
import './app/globals.css';

if (!document.getElementById('nimi-shell-bootstrap') && typeof __NIMI_APP_SHELL_BOOTSTRAP__ !== 'undefined') {
  const script = document.createElement('script');
  script.id = 'nimi-shell-bootstrap';
  script.type = 'application/json';
  script.textContent = JSON.stringify(__NIMI_APP_SHELL_BOOTSTRAP__);
  (document.head ?? document.documentElement).appendChild(script);
}
const shell = ensureNimiShellMounted(document);

function connectionErrorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message === 'runtime-service-unavailable'
    ? 'Nimi is unavailable. Open Nimi, then retry the connection.'
    : message;
}

function DesktopApp() {
  const { snapshot, viewKey, scope, revoked } = useNimiShell();
  const isRevoked = revoked || isRevokedSnapshot(snapshot);
  const connected = snapshot.runtime.status === 'connected' && !isRevoked;
  const activeKey = connected
    ? resolveStableViewKey(viewKey, snapshot, scope) ?? 'desktop'
    : null;
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [message, setMessage] = useState('Connecting to Nimi…');

  const desktopClient = useMemo<VaneClient>(
    () => ({
      ...vane,
      kind: 'desktop',
      scopeKey: activeKey ?? undefined,
      workspaceKey: activeKey ?? undefined,
    }),
    [activeKey],
  );

  useEffect(() => {
    if (!connected || !activeKey) {
      resetClientSettings();
      setState('loading');
      return;
    }
    const controller = new AbortController();
    setState('loading');
    void (async () => {
      let step = 'Vane workspace';
      try {
        await vane.ready();
        if (controller.signal.aborted) return;
        step = 'Saved preferences';
        const loaded = await vane.settings.get(controller.signal);
        if (controller.signal.aborted) return;
        setClientSettings(loaded);
        setState('ready');
      } catch (error) {
        if (controller.signal.aborted) return;
        setMessage(`${step}: ${connectionErrorMessage(error)}`);
        setState('unavailable');
      }
    })();
    return () => {
      controller.abort();
    };
  }, [connected, activeKey]);

  if (isRevoked) return null;
  if (!connected || !activeKey) {
    const waiting =
      snapshot.identity.status === 'checking' ||
      snapshot.runtime.status === 'connecting' ||
      snapshot.runtime.status === 'recovering';
    return (
      <main className="flex min-h-screen items-center justify-center p-8 text-black/80 dark:text-white/80">
        <div className="max-w-md space-y-4">
          <h1 className="text-2xl font-semibold">Vane</h1>
          <p className="text-sm">
            {waiting
              ? 'Connecting to Nimi…'
              : snapshot.issue?.message ||
                'Nimi is unavailable. Open Nimi Home, then connect to open your local research workspace.'}
          </p>
          {!waiting && (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() =>
                  void requireNimiRuntime({
                    feature: 'Vane desktop workspace',
                    action: 'ai',
                  })
                }
                className="rounded-lg bg-[#24A0ED] px-4 py-2 text-sm text-white"
              >
                Connect in Nimi
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg border border-light-200 dark:border-dark-200 px-4 py-2 text-sm"
              >
                Reload
              </button>
            </div>
          )}
        </div>
      </main>
    );
  }
  if (state === 'ready') {
    return (
      <VaneClientProvider client={desktopClient}>
        <Workspace key={activeKey} />
      </VaneClientProvider>
    );
  }
  return (
    <main className="flex min-h-screen items-center justify-center p-8 text-black/80 dark:text-white/80">
      <div className="max-w-md space-y-4">
        <h1 className="text-2xl font-semibold">Vane</h1>
        <p className="text-sm">{message}</p>
        {state === 'unavailable' && (
          <button
            onClick={() => window.location.reload()}
            className="rounded-lg bg-[#24A0ED] px-4 py-2 text-sm text-white"
          >
            Reload and reconnect
          </button>
        )}
      </div>
    </main>
  );
}

const root = createRoot(document.getElementById('root')!);
root.render(
  <ThemeProvider>
    <NimiShellProvider carrier="desktop">
      <DesktopApp />
      <Toaster />
    </NimiShellProvider>
  </ThemeProvider>,
);
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    root.unmount();
    shell?.session?.dispose();
  });
}
