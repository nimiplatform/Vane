import { createRoot } from 'react-dom/client';
import { useEffect, useState, type ReactNode } from 'react';
import { Toaster } from 'sonner';
import { ensureNimiShellMounted } from '@nimiplatform/app-shell/runtime';
import { vane } from './nimi/client';
import { NimiShellProvider, useNimiShell } from './nimi/shell-context';
import { setClientSettings } from './lib/config/clientRegistry';
import ThemeProvider from './components/theme/Provider';
import { VaneClientProvider } from './nimi/client-context';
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

function AppGate({ children }: { children: ReactNode }) {
  const { snapshot } = useNimiShell();
  const connected = snapshot.runtime.status === 'connected';
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [message, setMessage] = useState('Connecting to Nimi…');

  useEffect(() => {
    if (!connected) {
      setState('loading');
      return;
    }
    let active = true;
    setState('loading');
    void (async () => {
      let step = 'Vane workspace';
      try {
        await vane.ready();
        step = 'Saved preferences';
        const loaded = await vane.settings.get();
        if (!active) return;
        setClientSettings(loaded);
        setState('ready');
      } catch (error) {
        if (!active) return;
        setMessage(`${step}: ${connectionErrorMessage(error)}`);
        setState('unavailable');
      }
    })();
    return () => {
      active = false;
    };
  }, [connected]);

  if (!connected) return null;
  if (state === 'ready') return children;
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
    <NimiShellProvider>
      <AppGate>
        <VaneClientProvider client={{ ...vane, kind: 'desktop' }}>
          <Workspace />
        </VaneClientProvider>
      </AppGate>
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
